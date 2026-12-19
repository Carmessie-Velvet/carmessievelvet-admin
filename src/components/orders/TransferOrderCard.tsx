"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Banknote, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { SectionIcon } from "@/components/ui/section-icon";
import { ReceiptPreview } from "@/components/orders/ReceiptPreview";
import { ReceiptViewerDialog } from "@/components/orders/ReceiptViewerDialog";
import { TransferProgress } from "@/components/orders/TransferProgress";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api-client";
import { formatPhone } from "@/lib/conversation-view";
import { formatCurrency } from "@/lib/format-currency";
import { channelLabel } from "@/lib/order-view";
import { isFullyPaid, transferNextStep, transferStepIndex } from "@/lib/transfer-flow";
import { cn } from "@/lib/utils";
import { orderService } from "@/services/order-service";
import type { ApiOrder, ApiOrderLink, ApiOrderPayment } from "@/types/orders";

const KIND_LABEL = { DEPOSIT: "Anticipo", BALANCE: "Saldo" } as const;
const PAYMENT_STATUS_LABEL = {
  UNDER_REVIEW: "Por validar",
  APPROVED: "Aprobado",
  REJECTED: "Rechazado",
} as const;

const dateTime = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});
const formatDate = (iso?: string | null) => (iso ? dateTime.format(new Date(iso)) : "—");

function errorText(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

interface TransferOrderCardProps {
  order: ApiOrder;
  /** `SUPPORT` no opera apartados (la API responde 403): sólo se ve el resumen. */
  canOperate: boolean;
  onOrderChange: (order: ApiOrder) => void;
}

/**
 * Operación de un pedido por transferencia: comprobantes (ver / aprobar /
 * rechazar), marcar listo, regenerar el enlace y cancelar con reembolso
 * manual. Reemplaza al control de estatus genérico mientras el apartado está
 * abierto: sus transiciones son las del flujo, no un estatus libre.
 *
 * Mientras está abierto se arma como un pedido normal: la barra de avance de sus
 * cinco momentos y la tarjeta «Siguiente paso» (`lib/transfer-flow.ts`) con lo
 * que toca en ese momento — con el comprobante a la vista y las acciones
 * grandes cuando hay que validar un pago —, y debajo el detalle de pagos y plazos.
 */
export function TransferOrderCard({ order, canOperate, onOrderChange }: TransferOrderCardProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ApiOrderPayment | null>(null);
  const [viewing, setViewing] = useState<ApiOrderPayment | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [link, setLink] = useState<ApiOrderLink | null>(null);
  const { confirm } = useConfirmDialog();

  const payments = order.payments ?? [];
  // Lo registró el asistente de WhatsApp y la clienta aún no sabe de él: sin enlace ni avisos hasta confirmarlo.
  const isDraft = order.status === "PENDING_APPROVAL";

  async function run<T>(key: string, action: () => Promise<T>, success: string) {
    setBusy(key);
    try {
      const result = await action();
      toast.success(success);
      return result;
    } catch (err) {
      toast.error(errorText(err, "No se pudo completar la acción."));
      return undefined;
    } finally {
      setBusy(null);
    }
  }

  async function approve(payment: ApiOrderPayment) {
    const updated = await run(
      `approve-${payment.id}`,
      () => orderService.approvePayment(order.id, payment.id),
      payment.kind === "DEPOSIT" ? "Anticipo aprobado: pedido apartado." : "Saldo aprobado: pedido pagado."
    );
    if (updated) onOrderChange(updated);
  }

  async function confirmReject() {
    if (!rejectTarget || !rejectReason.trim()) return;
    const updated = await run(
      `reject-${rejectTarget.id}`,
      () => orderService.rejectPayment(order.id, rejectTarget.id, rejectReason.trim()),
      "Comprobante rechazado; se avisó a la clienta."
    );
    if (updated) {
      onOrderChange(updated);
      setRejectTarget(null);
      setRejectReason("");
    }
  }

  async function markReady() {
    const paidInFull = isFullyPaid(order);
    const confirmed = await confirm({
      title: "¿La pieza ya está terminada?",
      description: paidInFull
        ? "Ya pagó todo, envío incluido: se le avisa por WhatsApp, el pedido pasa a «Pagada» y toca preparar su envío. No se puede deshacer."
        : "Se le avisa a la clienta por WhatsApp que ya puede liquidar su saldo y empieza a correr su plazo. No se puede deshacer.",
      confirmLabel: paidInFull ? "Sí, pasar a pagada" : "Sí, pedir liquidación",
      cancelLabel: "Todavía no",
    });
    if (!confirmed) return;
    const updated = await run(
      "ready",
      () => orderService.markOrderReady(order.id),
      paidInFull
        ? "Listo: el pedido pasó a «Pagada»; toca preparar su envío."
        : "Listo: se le pidió a la clienta liquidar su saldo y ya corre su plazo."
    );
    if (updated) onOrderChange(updated);
  }

  async function confirmDraft() {
    const result = await run(
      "confirm",
      () => orderService.confirmOrderDraft(order.id),
      "Apartado confirmado: se avisó a la clienta."
    );
    if (result) {
      onOrderChange(result.order);
      setLink(result.link);
    }
  }

  async function regenerate() {
    const result = await run("link", () => orderService.regenerateOrderLink(order.id), "Enlace nuevo generado.");
    if (result) setLink(result);
  }

  async function confirmCancel() {
    if (!cancelReason.trim()) return;
    const amount = refundAmount.trim() ? Number(refundAmount) : undefined;
    if (amount !== undefined && (!Number.isFinite(amount) || amount < 0)) {
      toast.error("El monto reembolsado no es válido.");
      return;
    }
    const updated = await run(
      "cancel",
      () =>
        orderService.cancelTransferOrder(order.id, {
          reason: cancelReason.trim(),
          manualRefundAmount: amount,
          manualRefundNote: refundNote.trim() || undefined,
        }),
      isDraft ? "Apartado rechazado." : "Apartado cancelado."
    );
    if (updated) {
      onOrderChange(updated);
      setCancelOpen(false);
    }
  }

  const stepIndex = transferStepIndex(order.status);
  const next = transferNextStep(order, canOperate);
  const reviewing = next?.reviewing ?? null;
  const tone = next?.tone ?? "light";
  // Los botones de la tarjeta se adaptan al fondo: blanco sobre el vino de «te toca», contorno sobre el rojo de «atrasado».
  const primaryCls = tone === "dark" ? "bg-white text-primary hover:bg-white/90" : "";
  const quietCls =
    tone === "dark"
      ? "border-white/40 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit"
      : tone === "alert"
        ? "border-current/30 bg-transparent text-inherit hover:bg-black/5 hover:text-inherit"
        : "";
  const big = "h-11 px-5 text-sm font-bold";

  return (
    <>
      {stepIndex !== null && (
        <Card className="px-4 py-3 md:px-5">
          <TransferProgress stepIndex={stepIndex} />
        </Card>
      )}

      {next && (
        <section
          aria-label="Siguiente paso"
          className={cn(
            "flex flex-col gap-2.5 rounded-2xl border px-4 py-4 md:px-5",
            tone === "dark" && "border-primary bg-primary text-primary-foreground",
            tone === "alert" && "border-chip-red-fg/20 bg-chip-red text-chip-red-fg",
            tone === "light" && "border-border bg-card"
          )}
        >
          <p className="text-[11px] font-extrabold tracking-wide uppercase opacity-80">{next.kicker}</p>
          <h2 className="text-lg leading-snug font-black tracking-tight md:text-xl">{next.title}</h2>
          <p className="max-w-prose text-[13px] leading-relaxed opacity-90 md:text-sm">{next.body}</p>

          {canOperate && reviewing && (
            <>
              <ReceiptPreview
                orderId={order.id}
                paymentId={reviewing.id}
                mime={reviewing.receiptMime}
                onOpen={() => setViewing(reviewing)}
              />
              <p className="text-xs opacity-80">
                Subido {formatDate(reviewing.submittedAt)}
                {reviewing.kind === "BALANCE" &&
                  ` · incluye envío ${formatCurrency(reviewing.shipping)} y recargo ${formatCurrency(reviewing.lateFee)}`}
              </p>
            </>
          )}

          {canOperate && (
            <div className="flex flex-wrap gap-2 pt-1">
              {isDraft && (
                <>
                  <Button className={cn(big, primaryCls)} disabled={busy !== null} onClick={() => void confirmDraft()}>
                    Confirmar apartado
                  </Button>
                  <Button variant="outline" className={cn(big, quietCls)} disabled={busy !== null} onClick={() => setCancelOpen(true)}>
                    Rechazar apartado
                  </Button>
                </>
              )}
              {reviewing && (
                <>
                  <Button className={cn(big, primaryCls)} disabled={busy !== null} onClick={() => void approve(reviewing)}>
                    {reviewing.kind === "DEPOSIT" ? (reviewing.shipping > 0 ? "Aprobar pago completo" : "Aprobar anticipo") : "Aprobar liquidación"}
                  </Button>
                  <Button variant="outline" className={cn(big, quietCls)} disabled={busy !== null} onClick={() => setRejectTarget(reviewing)}>
                    Rechazar comprobante
                  </Button>
                </>
              )}
              {order.status === "RESERVED" && (
                <Button className={cn(big, primaryCls)} disabled={busy !== null} onClick={() => void markReady()}>
                  {isFullyPaid(order) ? "Pieza lista · pasar a pagada" : "Pieza lista · pedir liquidación"}
                </Button>
              )}
            </div>
          )}

          {/* Lo que casi nunca hace falta, a un lado de la acción principal. */}
          {canOperate && !isDraft && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className={quietCls} disabled={busy !== null} onClick={() => void regenerate()}>
                Regenerar enlace
              </Button>
              <Button
                variant={tone === "light" ? "destructive" : "outline"}
                size="sm"
                className={tone === "light" ? "" : quietCls}
                disabled={busy !== null}
                onClick={() => setCancelOpen(true)}
              >
                Cancelar apartado
              </Button>
            </div>
          )}
        </section>
      )}

      {link && <LinkNotice link={link} />}

    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <SectionIcon icon={Banknote} index={0} />
          <div>
            <CardTitle>Apartado por transferencia</CardTitle>
            <CardDescription>
              {channelLabel(order.channel)} · {order.customerName ?? "Sin nombre"}
              {order.customerPhone ? ` · ${formatPhone(order.customerPhone)}` : ""}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
          <Fact label="Anticipo" value={order.depositAmount !== undefined ? formatCurrency(order.depositAmount) : "—"} />
          {(order.lateFee ?? 0) > 0 && <Fact label="Recargo acumulado" value={formatCurrency(order.lateFee ?? 0)} />}
          {/* Las fechas del plazo no existen hasta que se pide la liquidación: antes saldrían como «—». */}
          {order.readyAt && <Fact label="Pieza lista desde" value={formatDate(order.readyAt)} />}
          {order.balanceDueAt && <Fact label="Liquida sin recargo hasta" value={formatDate(order.balanceDueAt)} />}
          {order.forfeitAt && <Fact label="Se cancela y pierde el anticipo el" value={formatDate(order.forfeitAt)} />}
          {order.manualRefund ? (
            <Fact label="Reembolso manual" value={`${formatCurrency(order.manualRefund)}${order.manualRefundNote ? ` — ${order.manualRefundNote}` : ""}`} />
          ) : null}
        </dl>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-1 pr-3">Pago</th>
                <th className="py-1 pr-3">Monto</th>
                <th className="py-1 pr-3">Enviado</th>
                <th className="py-1 pr-3">Estado</th>
                <th className="py-1" />
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-3 text-muted-foreground">Todavía no hay comprobantes.</td>
                </tr>
              )}
              {payments.map((p) => (
                <tr key={p.id} className="border-t align-top">
                  <td className="py-2 pr-3">{KIND_LABEL[p.kind]}</td>
                  <td className="py-2 pr-3">
                    {formatCurrency(p.amount)}
                    {p.kind === "BALANCE" && (
                      <span className="block text-xs text-muted-foreground">
                        incl. envío {formatCurrency(p.shipping)} y recargo {formatCurrency(p.lateFee)}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-3">{formatDate(p.submittedAt)}</td>
                  <td className="py-2 pr-3">
                    <Badge variant={p.status === "APPROVED" ? "default" : p.status === "REJECTED" ? "destructive" : "secondary"}>
                      {PAYMENT_STATUS_LABEL[p.status]}
                    </Badge>
                    {p.rejectionReason && <span className="block text-xs text-muted-foreground">{p.rejectionReason}</span>}
                  </td>
                  <td className="py-2">
                    {canOperate && (
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => setViewing(p)}>
                          <Eye className="size-3.5" /> Ver
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </CardContent>
    </Card>

      <ReceiptViewerDialog
        open={!!viewing}
        onOpenChange={(o) => !o && setViewing(null)}
        orderId={order.id}
        paymentId={viewing?.id ?? null}
        title={`Comprobante del ${viewing ? KIND_LABEL[viewing.kind].toLowerCase() : "pago"}`}
        filename={`comprobante-${order.orderNumber}-${viewing ? KIND_LABEL[viewing.kind].toLowerCase() : "pago"}`}
      />

      <Dialog open={!!rejectTarget} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rechazar comprobante</DialogTitle>
            <DialogDescription>El motivo se envía a la clienta y el pedido regresa un paso para que suba otro.</DialogDescription>
          </DialogHeader>
          <Textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Ej. El monto no coincide / imagen ilegible" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Volver</Button>
            <Button variant="destructive" disabled={!rejectReason.trim() || busy !== null} onClick={() => void confirmReject()}>Rechazar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isDraft ? "Rechazar apartado" : "Cancelar apartado"}</DialogTitle>
            <DialogDescription>
              {isDraft
                ? "La clienta no recibe ningún aviso: avísale tú por la conversación si hace falta. Anota el motivo para el registro."
                : "Libera el inventario y el cupón si el anticipo ya se había aprobado. No mueve dinero: si devuelves algo, hazlo por transferencia y regístralo aquí."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cancel-reason">Motivo</Label>
              <Textarea id="cancel-reason" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="refund-amount">Reembolso manual (opcional, MXN)</Label>
              <Input id="refund-amount" type="number" min="0" step="0.01" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="refund-note">Nota del reembolso (opcional)</Label>
              <Input id="refund-note" value={refundNote} onChange={(e) => setRefundNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Volver</Button>
            <Button variant="destructive" disabled={!cancelReason.trim() || busy !== null} onClick={() => void confirmCancel()}>
              {isDraft ? "Rechazar apartado" : "Cancelar apartado"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

/** El token sólo se ve una vez: se muestra completo y con botón de copiar. */
export function LinkNotice({ link }: { link: ApiOrderLink }) {
  const text = link.url ?? link.token;
  return (
    <div className="flex flex-col gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
      <p className="font-medium">Enlace de la clienta — solo se muestra ahora.</p>
      <p className="text-xs text-muted-foreground">
        No se guarda: si lo pierdes, regenera uno (el anterior deja de funcionar).
        {!link.url && " El enlace salió incompleto (falta configurar la dirección de la tienda en el sistema), por eso se muestra solo la clave. Avisa a quien administra el sistema."}
      </p>
      <div className="flex gap-2">
        <Input readOnly value={text} onFocus={(e) => e.currentTarget.select()} />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => toast.success("Enlace copiado."));
          }}
        >
          Copiar
        </Button>
      </div>
    </div>
  );
}
