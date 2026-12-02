"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  Download,
  HelpCircle,
  History,
  Loader2,
  Mail,
  MapPin,
  Package,
  Pencil,
  Printer,
  Receipt,
  RefreshCw,
  Send,
  StickyNote,
  Truck,
  Undo2,
} from "lucide-react";
import { orderService } from "@/services/order-service";
import { enviatodoService } from "@/services/enviatodo-service";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { canOperateOrders } from "@/lib/nav-access";
import { Textarea } from "@/components/ui/textarea";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { TransferOrderCard } from "@/components/orders/TransferOrderCard";
import { RefundDialog, type RefundPayload } from "@/components/orders/RefundDialog";
import { ChangeVariantDialog } from "@/components/orders/ChangeVariantDialog";
import { ChangeOrderEmailDialog } from "@/components/orders/ChangeOrderEmailDialog";
import { ChangeOrderTrackingDialog } from "@/components/orders/ChangeOrderTrackingDialog";
import { formatCurrency } from "@/lib/format-currency";
import {
  CANCELLABLE_STATUSES,
  isAutomatedShipping,
  NEXT_MANUAL_STATUS,
  ORDER_STATUS_LABEL,
  REFUND_MODE_LABEL,
  RESEND_EMAIL_ROLES,
  RESEND_TEMPLATE_LABEL,
  resendEmailLabelFor,
  RETURN_REQUEST_STATUS_LABEL,
  statusBadgeVariant,
  TRACKING_CHANGE_ELIGIBLE_STATUSES,
  TRACKING_CHANGE_ROLES,
  VARIANT_CHANGE_ELIGIBLE_STATUSES,
  type ApiAdminOrderShipment,
  type ApiOrder,
  type OrderItem,
} from "@/types/orders";
import type { ApiEnviatodoPackage, ApiShipmentQuote } from "@/types/shipping";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SectionIcon } from "@/components/ui/section-icon";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const SHIPMENT_ELIGIBLE_STATUSES: ApiOrder["status"][] = ["PAID", "PROCESSING"];

// La API contesta estos errores en inglés; en el panel se muestran en español
// y, en el caso del enfriamiento, con los segundos que faltan.
function resendEmailErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return "No se pudo reenviar el correo.";
  if (err.status === 409) {
    const wait = err.message.match(/wait (\d+) seconds/)?.[1];
    if (wait) {
      return `Ya se reenvió un correo de este pedido hace un momento. Espera ${wait} segundos para volver a enviarlo.`;
    }
    if (/no active email template/i.test(err.message)) {
      return "No hay una plantilla de correo activa para este estatus, así que no hay nada que reenviar.";
    }
    if (/awaiting payment/i.test(err.message)) {
      return "El pedido sigue pendiente de pago: todavía no hay un correo que reenviar.";
    }
  }
  if (err.status === 502) {
    return "El proveedor de correo no pudo enviarlo. Intenta de nuevo en un momento.";
  }
  return err.message;
}

function packageLabel(pkg: ApiEnviatodoPackage): string {
  const dims =
    pkg.length && pkg.width && pkg.height
      ? `${pkg.length}×${pkg.width}×${pkg.height} cm`
      : null;
  const parts = [pkg.name ?? pkg.id ?? "Paquete", dims, pkg.weight ? `${pkg.weight} kg` : null]
    .filter(Boolean)
    .join(" — ");
  return pkg.isDefault ? `${parts} (default)` : parts;
}

/**
 * Explicación en español llano de qué significa cada paso — tal como lo
 * describió el equipo de back (mensaje de Efren Almanza, 5/9/26): "en
 * preparación" es trabajo humano (buscar/empacar), generar la guía deja el
 * pedido listo para que Estafeta lo recolecte, y de ahí en adelante el
 * estatus avanza solo según lo que reporte la paquetería — todo esto solo
 * aplica a envíos EXPRESS, STANDARD sigue siendo 100% manual.
 */
const STATUS_GUIDE: { title: string; body: string }[] = [
  { title: "Pagada", body: "El cliente ya pagó. Es momento de empezar a preparar el pedido (todas las piezas son sobre pedido)." },
  {
    title: "En proceso",
    body: "Estás armando el pedido: buscas la prenda, la revisas y la empacas. Cuando esté lista: si el envío es EXPRESS, genera la guía (tarjeta de abajo) — la orden pasa sola a \"En proceso\". Si es STANDARD, avanza el estatus a mano con el botón de arriba.",
  },
  {
    title: "Guía generada (solo EXPRESS)",
    body: "Ya se creó la guía de Estafeta. Descarga el PDF, imprímelo y entrega el paquete cuando pasen a recolectarlo — de aquí en adelante el estado avanza solo. Si algo falla con Enviatodo, queda un botón manual de respaldo en \"Estado del pedido\".",
  },
  {
    title: "Enviada / Entregada",
    body: "Para EXPRESS esto lo actualiza solo el sistema según lo que reporte Estafeta (puede tardar hasta 30 min) — normalmente no hace falta tocar nada (si algo falla, hay un botón manual de respaldo arriba). Para STANDARD lo marcas tú a mano con el botón de arriba.",
  },
  {
    title: "Cancelada / Reembolsada",
    body: "Solo se llega aquí desde el botón \"Cancelar orden\" (o \"Reembolsar\", si el pedido ya salió) — nunca cambia sola.",
  },
];

function StatusGuideCard() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3">
          <SectionIcon icon={HelpCircle} index={0} />
          <div>
            <CardTitle className="text-base">¿Qué significa cada paso?</CardTitle>
            <CardDescription>Guía rápida del ciclo de vida de una orden.</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {STATUS_GUIDE.map((item) => (
          <div key={item.title}>
            <p className="text-sm font-medium">{item.title}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{item.body}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function OrderDetailPage() {
  const router = useRouter();
  const { prompt, confirm } = useConfirmDialog();
  const { user } = useAuth();
  // Atención al cliente (`SUPPORT`) solo ve la orden, reenvía el correo, deja
  // notas y descarga la guía: sin estatus, cancelar/reembolsar, guías nuevas,
  // tallas ni devoluciones, y sin pedirle a la API lo que ese rol no puede ver
  // (paquetes de Enviatodo, la vista del envío con el costo real). La API
  // responde 403 a todo eso de todos modos; esto evita ofrecer de más.
  const canOperate = canOperateOrders(user?.roles ?? []);
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<ApiOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [carrier, setCarrier] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminNotesDraft, setAdminNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [approveReturnDialogOpen, setApproveReturnDialogOpen] = useState(false);
  const [variantItem, setVariantItem] = useState<OrderItem | null>(null);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [trackingDialogOpen, setTrackingDialogOpen] = useState(false);
  const [resending, setResending] = useState(false);

  const [packages, setPackages] = useState<ApiEnviatodoPackage[] | null>(null);
  const [selectedPackageId, setSelectedPackageId] = useState("");
  const [shipmentBusy, setShipmentBusy] = useState(false);
  const [labelBusy, setLabelBusy] = useState(false);

  const [quotes, setQuotes] = useState<ApiShipmentQuote[] | null>(null);
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState<ApiShipmentQuote | null>(null);
  const [adminShipment, setAdminShipment] = useState<ApiAdminOrderShipment | null>(null);

  useEffect(() => {
    let cancelled = false;

    orderService
      .getOrder(params.id)
      .then((data) => {
        if (!cancelled) {
          setOrder(data);
          setTrackingNumber(data.trackingNumber ?? "");
          setCarrier(data.carrier ?? "");
          setAdminNotesDraft(data.adminNotes ?? "");
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "No se pudo cargar la orden.");
      });

    return () => {
      cancelled = true;
    };
  }, [params.id, router]);

  useEffect(() => {
    if (
      !canOperate ||
      !order ||
      order.shipment ||
      !isAutomatedShipping(order.shippingMethod) ||
      !SHIPMENT_ELIGIBLE_STATUSES.includes(order.status)
    ) {
      return;
    }

    let cancelled = false;

    enviatodoService
      .getPackages()
      .then((data) => {
        if (cancelled) return;
        setPackages(data);
        const defaultPkg = data.find((p) => p.isDefault) ?? data[0];
        if (defaultPkg?.id) setSelectedPackageId(defaultPkg.id);
      })
      .catch(() => {
        if (!cancelled) toast.error("No se pudieron cargar los paquetes de Enviatodo.");
      });

    return () => {
      cancelled = true;
    };
    // Solo se necesita una vez, cuando la orden queda elegible para generar guía.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canOperate, order?.id, order?.status, order?.shipment]);

  useEffect(() => {
    if (!canOperate || !order?.shipment) return;

    let cancelled = false;
    orderService
      .getAdminShipment(order.id)
      .then((data) => {
        if (!cancelled) setAdminShipment(data);
      })
      .catch(() => {
        // No es crítico — la card ya muestra lo básico desde order.shipment.
      });

    return () => {
      cancelled = true;
    };
  }, [canOperate, order?.id, order?.shipment]);

  async function fetchQuotes() {
    if (!order) return;

    setQuotesLoading(true);
    setQuotes(null);
    setSelectedQuote(null);
    try {
      const data = await orderService.quoteShipment(order.id, selectedPackageId || undefined);
      setQuotes(data);
      if (data.length === 0) {
        toast.warning("Ninguna paquetería respondió con cotización — puede ser algo pasajero.");
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudieron cotizar las paqueterías.");
    } finally {
      setQuotesLoading(false);
    }
  }

  async function generateShipment() {
    if (!order) return;

    setShipmentBusy(true);
    try {
      await orderService.createShipment(
        order.id,
        selectedPackageId || undefined,
        selectedQuote?.providerId,
        selectedQuote?.providerServiceId
      );
      const refreshed = await orderService.getOrder(order.id);
      setOrder(refreshed);
      setTrackingNumber(refreshed.trackingNumber ?? "");
      setQuotes(null);
      setSelectedQuote(null);
      toast.success("Guía generada correctamente.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo generar la guía.");
    } finally {
      setShipmentBusy(false);
    }
  }

  async function downloadLabel() {
    if (!order) return;

    setLabelBusy(true);
    try {
      const blob = await orderService.downloadShipmentLabel(order.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `guia-${order.orderNumber}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo descargar la guía.");
    } finally {
      setLabelBusy(false);
    }
  }

  async function advanceStatus() {
    if (!order) return;
    const next = NEXT_MANUAL_STATUS[order.status];
    if (!next) return;

    // Una orden con envío automatizado avanza sola (guía de Enviatodo +
    // cron de Estafeta) — este botón existe solo por si ese flujo falla, así
    // que se confirma antes de saltárselo.
    if (isAutomatedShipping(order.shippingMethod)) {
      const confirmed = await confirm({
        title: `¿Marcar como ${ORDER_STATUS_LABEL[next]} a mano?`,
        description:
          `Este pedido es de envío automatizado: normalmente su estado avanza solo según Enviatodo/Estafeta. ` +
          `Úsalo solo si algo falló y no se puede actualizar de otra forma. ` +
          `Al cambiarlo se le envía al comprador el correo de "${ORDER_STATUS_LABEL[next]}" y queda registrado en el historial.`,
        confirmLabel: `Sí, marcar como ${ORDER_STATUS_LABEL[next]}`,
        cancelLabel: "Volver",
      });
      if (!confirmed) return;
    }

    setBusy(true);
    try {
      const updated = await orderService.updateOrderStatus(
        order.id,
        next,
        next === "SHIPPED" ? trackingNumber || undefined : undefined,
        next === "SHIPPED" ? carrier || undefined : undefined
      );
      setOrder(updated);
      setCarrier(updated.carrier ?? "");
      toast.success(`Orden marcada como ${ORDER_STATUS_LABEL[next]}.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo actualizar el estado.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelConfirm({ reason, refundMode, amount }: RefundPayload) {
    if (!order) return;
    try {
      const updated = await orderService.cancelOrder(order.id, reason, { refundMode, amount });
      setOrder(updated);
      toast.success(
        order.status === "PENDING"
          ? "Orden cancelada."
          : refundOnly
            ? "Pedido reembolsado."
            : "Orden cancelada y reembolsada."
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : refundOnly ? "No se pudo reembolsar el pedido." : "No se pudo cancelar la orden.");
      throw err;
    }
  }

  async function handleApproveReturnConfirm({ reason, refundMode, amount }: RefundPayload) {
    if (!order) return;
    try {
      const updated = await orderService.cancelOrder(order.id, reason, { refundMode, amount });
      setOrder(updated);
      toast.success("Devolución aprobada y reembolsada.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo aprobar la devolución.");
      throw err;
    }
  }

  async function handleRejectReturn() {
    if (!order) return;
    const reason = await prompt({
      title: "Rechazar devolución",
      description: "¿Por qué se rechaza esta solicitud? Se le manda por correo al comprador.",
      placeholder: "Motivo del rechazo",
      confirmLabel: "Rechazar solicitud",
      cancelLabel: "Volver",
    });
    if (reason === null || !reason.trim()) return;

    setBusy(true);
    try {
      const updated = await orderService.rejectReturnRequest(order.id, reason.trim());
      setOrder(updated);
      toast.success("Solicitud de devolución rechazada.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo rechazar la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAdminNotes() {
    if (!order) return;
    setSavingNotes(true);
    try {
      const trimmed = adminNotesDraft.trim();
      const updated = await orderService.updateAdminNotes(order.id, trimmed || null);
      setOrder(updated);
      setAdminNotesDraft(updated.adminNotes ?? "");
      toast.success("Nota interna actualizada.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar la nota.");
    } finally {
      setSavingNotes(false);
    }
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
        <Link
          href="/ordenes"
          className={cn(buttonVariants({ variant: "outline" }), "w-fit gap-1.5")}
        >
          <ArrowLeft className="size-4" />
          Volver a órdenes
        </Link>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  const automated = isAutomatedShipping(order.shippingMethod);
  const next = NEXT_MANUAL_STATUS[order.status];
  // Un apartado abierto se opera desde TransferOrderCard (sus transiciones son
  // las del flujo, no un estatus libre); al quedar PAID es un pedido normal.
  const transferOpen =
    order.paymentMode === "TRANSFER" &&
    ["AWAITING_DEPOSIT", "DEPOSIT_UNDER_REVIEW", "RESERVED", "READY", "BALANCE_UNDER_REVIEW"].includes(order.status);
  const showManualAdvance = canOperate && Boolean(next) && !automated;
  const cancellable = canOperate && CANCELLABLE_STATUSES.includes(order.status);
  // Una orden ya enviada/entregada no se "cancela" — la API solo deja
  // reembolsarla (total o parcial), así que el botón y el diálogo lo dicen.
  const refundOnly = order.status === "SHIPPED" || order.status === "DELIVERED";
  // Orden de invitado = sin cuenta. Corregir su correo es solo para
  // SUPER_ADMIN (la API responde 403/409 si no — esto solo evita ofrecer el
  // botón); el correo de una cuenta registrada es un snapshot de la compra.
  const isGuest = !order.userId;
  const canEditEmail = isGuest && (user?.roles.includes("SUPER_ADMIN") ?? false);
  // La guía solo se corrige en un envío manual ya enviado: una orden con guía
  // activa de Enviatodo (`order.shipment`) tiene el número de la paquetería, no
  // uno capturado a mano, y la API la rechaza con 409. Tampoco antes de
  // «Enviada» — ahí el número todavía se captura con el botón de avanzar.
  const canEditTracking =
    TRACKING_CHANGE_ELIGIBLE_STATUSES.includes(order.status) &&
    !order.shipment &&
    (user?.roles.some((role) => TRACKING_CHANGE_ROLES.includes(role)) ?? false);
  // Reenviar el correo del estatus actual: solo hay uno que reenviar una vez
  // que la orden salió de «Pendiente» (`resendEmailLabelFor` no da etiqueta para PENDING), y
  // solo para quienes trabajan órdenes. La API repite ambas reglas (409/403).
  const resendEmailLabel = resendEmailLabelFor(order);
  const canResendEmail =
    Boolean(resendEmailLabel) &&
    Boolean(order.email) &&
    (user?.roles.some((role) => RESEND_EMAIL_ROLES.includes(role)) ?? false);

  async function handleResendEmail() {
    if (!order || !resendEmailLabel) return;
    const confirmed = await confirm({
      title: "¿Reenviar el correo del pedido?",
      description:
        `Se enviará a ${order.email} el correo del estatus actual («${resendEmailLabel}»). ` +
        `Úsalo cuando el cliente diga que no le llegó. Queda registrado en este pedido.`,
      confirmLabel: "Reenviar correo",
      cancelLabel: "Volver",
    });
    if (!confirmed) return;

    setResending(true);
    try {
      const updated = await orderService.resendOrderEmail(order.id);
      setOrder(updated);
      toast.success(`Correo «${resendEmailLabel}» reenviado a ${order.email}.`);
    } catch (err) {
      toast.error(resendEmailErrorMessage(err));
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link
          href="/ordenes"
          aria-label="Volver a órdenes"
          className={cn(buttonVariants({ variant: "outline", size: "icon" }))}
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{order.orderNumber}</h1>
            {order.orderNumber.startsWith("TMP-") && (
              <Badge
                variant="secondary"
                title="El folio oficial (CM-XXXXXX) se asigna cuando se confirma el pago — este es solo el folio temporal."
              >
                Folio pendiente de pago
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {new Date(order.createdAt).toLocaleString("es-MX")}
          </p>
        </div>
        <Link
          href={`/ordenes/${order.id}/imprimir`}
          target="_blank"
          rel="noopener"
          className={cn(buttonVariants({ variant: "outline" }), "gap-1.5")}
        >
          <Printer className="size-4" />
          Imprimir resumen
        </Link>
        <Badge variant={statusBadgeVariant(order.status)}>
          {ORDER_STATUS_LABEL[order.status]}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px] lg:items-start">
      <div className="flex flex-col gap-6">
      {order.paymentMode === "TRANSFER" && (
        <TransferOrderCard order={order} canOperate={canOperate} onOrderChange={setOrder} />
      )}
      {!transferOpen && (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <SectionIcon icon={Package} index={0} />
            <div>
              <CardTitle>Estado del pedido</CardTitle>
              <CardDescription>
                {order.status === "PENDING"
                  ? "Todavía no se confirma el pago — no hay acciones manuales disponibles."
                  : canOperate
                    ? "Avanza el estado a medida que se procesa el envío."
                    : "Consulta en qué va el pedido. Los cambios de estatus los hace el equipo de operación."}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          {showManualAdvance && next === "SHIPPED" && (
            <>
              <Input
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Número de rastreo (opcional)"
                className="max-w-56"
              />
              <Input
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                placeholder="Paquetería (ej. Correos de México)"
                className="max-w-56"
              />
            </>
          )}
          {showManualAdvance && next && (
            <Button type="button" disabled={busy} onClick={advanceStatus}>
              Marcar como {ORDER_STATUS_LABEL[next]}
            </Button>
          )}
          {canOperate && automated && order.status === "PAID" && (
            <p className="w-full text-sm text-muted-foreground">
              Genera la guía de envío (tarjeta de abajo) para iniciar el proceso — la orden pasará a
              &quot;En proceso&quot; automáticamente.
            </p>
          )}
          {automated && (order.status === "PROCESSING" || order.status === "SHIPPED") && (
            <p className="w-full text-sm text-muted-foreground">
              El estatus avanza automáticamente según Estafeta (se actualiza cada ~30 min).
            </p>
          )}
          {canOperate && automated && next && (
            <div className="flex w-full flex-col gap-3 rounded-lg border border-dashed border-border p-3">
              <p className="text-xs text-muted-foreground">
                Solo si algo falla con Enviatodo/Estafeta y el estado no se puede actualizar solo:
                puedes avanzarlo a mano.
              </p>
              {next === "SHIPPED" && (
                <div className="flex flex-wrap gap-3">
                  <Input
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Número de rastreo (opcional)"
                    className="max-w-56"
                  />
                  <Input
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                    placeholder="Paquetería (opcional)"
                    className="max-w-56"
                  />
                </div>
              )}
              <div>
                <Button type="button" variant="outline" disabled={busy} onClick={advanceStatus}>
                  Marcar como {ORDER_STATUS_LABEL[next]} (manual)
                </Button>
              </div>
            </div>
          )}
          {cancellable && (
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => setCancelDialogOpen(true)}
            >
              {refundOnly ? "Reembolsar" : "Cancelar orden"}
            </Button>
          )}
          {canOperate && !next && !cancellable && (
            <p className="text-sm text-muted-foreground">
              Esta orden ya está en un estado final.
            </p>
          )}
          {(order.trackingNumber || canEditTracking) && (
            <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
              {order.trackingNumber ? (
                <p>
                  Rastreo:{" "}
                  <span className="font-medium text-foreground">{order.trackingNumber}</span>
                  {order.carrier ? ` (${order.carrier})` : ""}
                </p>
              ) : (
                <p>Este pedido se envió sin número de rastreo.</p>
              )}
              {canEditTracking && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTrackingDialogOpen(true)}
                >
                  <Pencil />
                  {order.trackingNumber ? "Corregir guía" : "Agregar guía"}
                </Button>
              )}
            </div>
          )}
          {order.cancellationReason && (
            <p className="w-full text-sm text-muted-foreground">
              Motivo de cancelación: {order.cancellationReason}
            </p>
          )}
          {order.refundedAmount > 0 && (
            <p className="w-full text-sm text-muted-foreground">
              Reembolsado: <span className="font-medium text-foreground">{formatCurrency(order.refundedAmount)}</span>
              {" "}de {formatCurrency(order.total)}
            </p>
          )}
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <SectionIcon icon={MapPin} index={1} />
            <div>
              <CardTitle>Cliente y envío</CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-2">
                <span className="break-all">{order.email ?? "Sin correo"}</span>
                {isGuest && (
                  <Badge variant="secondary" title="Compró sin crear una cuenta.">
                    Invitado
                  </Badge>
                )}
              </CardDescription>
            </div>
          </div>
          {(canEditEmail || canResendEmail) && (
            <CardAction className="flex flex-wrap justify-end gap-2">
              {canResendEmail && (
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5"
                  disabled={resending}
                  onClick={handleResendEmail}
                >
                  {resending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  Reenviar correo
                </Button>
              )}
              {canEditEmail && (
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setEmailDialogOpen(true)}
                >
                  <Mail className="size-4" />
                  Corregir correo
                </Button>
              )}
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {order.shippingAddress ? (
            <>
              <p className="font-medium">{order.shippingAddress.fullName}</p>
              <p className="text-muted-foreground">{order.shippingAddress.phone}</p>
              <p className="text-muted-foreground sm:col-span-2">
                {order.shippingAddress.street} {order.shippingAddress.extNumber}
                {order.shippingAddress.intNumber ? `, Int. ${order.shippingAddress.intNumber}` : ""}
                , {order.shippingAddress.suburb}
              </p>
              <p className="text-muted-foreground sm:col-span-2">
                {order.shippingAddress.city}, {order.shippingAddress.state ?? order.shippingAddress.stateCode}{" "}
                {order.shippingAddress.postalCode}
                {order.shippingAddress.country ? `, ${order.shippingAddress.country}` : ""}
              </p>
              {order.shippingAddress.reference && (
                <p className="text-muted-foreground sm:col-span-2">
                  Referencia: {order.shippingAddress.reference}
                </p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground sm:col-span-2">
              Sin dirección todavía: se captura cuando la clienta liquida el saldo.
            </p>
          )}
          <p className="text-muted-foreground sm:col-span-2">
            Envío: <span className="font-medium text-foreground">{order.shippingMethod ?? "Se define al liquidar"}</span>
            {order.shippingMethodDescription ? ` — ${order.shippingMethodDescription}` : ""}
          </p>
          {order.carrier && (
            <p className="text-muted-foreground sm:col-span-2">
              Paquetería: <span className="font-medium text-foreground">{order.carrier}</span>
            </p>
          )}
          {order.notes && (
            <p className="mt-2 text-muted-foreground sm:col-span-2">Notas: {order.notes}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <SectionIcon icon={Truck} index={2} />
            <div>
              <CardTitle>Guía de envío</CardTitle>
              <CardDescription>
                {order.shipment
                  ? "Generada automáticamente vía Enviatodo/Estafeta."
                  : "Solo para métodos automatizados (ej. EXPRESS) — el estatus del proveedor se actualiza cada ~30 min."}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {order.shipment ? (
            <>
              <div className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <p className="text-muted-foreground">
                  Paquetería: <span className="font-medium text-foreground">{order.shipment.carrier}</span>
                </p>
                {order.shipment.trackingId && (
                  <p className="text-muted-foreground">
                    Guía: <span className="font-medium text-foreground">{order.shipment.trackingId}</span>
                  </p>
                )}
                {adminShipment?.providerServiceName && (
                  <p className="text-muted-foreground">
                    Servicio: <span className="font-medium text-foreground">{adminShipment.providerServiceName}</span>
                  </p>
                )}
                {adminShipment?.quotedAmount !== undefined && (
                  <p className="text-muted-foreground">
                    Costo real: <span className="font-medium text-foreground">{formatCurrency(adminShipment.quotedAmount)}</span>
                  </p>
                )}
                <p className="text-muted-foreground sm:col-span-2">
                  Estatus de la paquetería:{" "}
                  {order.shipment.carrierStatus ? (
                    <Badge variant="secondary">{order.shipment.carrierStatus}</Badge>
                  ) : (
                    "Sin actualizaciones todavía"
                  )}
                  {order.shipment.carrierStatusAt &&
                    ` — ${new Date(order.shipment.carrierStatusAt).toLocaleString("es-MX")}`}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="w-fit gap-1.5"
                disabled={labelBusy}
                onClick={downloadLabel}
              >
                <Download className="size-4" />
                {labelBusy ? "Descargando..." : "Descargar guía (PDF)"}
              </Button>
            </>
          ) : !automated ? (
            <p className="text-sm text-muted-foreground">
              El método de envío de esta orden ({order.shippingMethod}) se gestiona manualmente —
              no se genera guía automática.
            </p>
          ) : !canOperate ? (
            <p className="text-sm text-muted-foreground">
              Todavía no hay una guía generada para esta orden. La genera el equipo de operación.
            </p>
          ) : SHIPMENT_ELIGIBLE_STATUSES.includes(order.status) ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Select
                  value={selectedPackageId || null}
                  onValueChange={(v) => {
                    setSelectedPackageId(v ?? "");
                    setQuotes(null);
                    setSelectedQuote(null);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-80">
                    <SelectValue placeholder="Selecciona un paquete">
                      {(id: string) => {
                        const pkg = packages?.find((p) => p.id === id);
                        return pkg ? packageLabel(pkg) : "Selecciona un paquete";
                      }}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(packages ?? []).map((pkg) => (
                      <SelectItem key={pkg.id} value={pkg.id ?? ""}>
                        {packageLabel(pkg)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5"
                  disabled={quotesLoading || !packages}
                  onClick={fetchQuotes}
                >
                  <RefreshCw className={cn("size-4", quotesLoading && "animate-spin")} />
                  {quotesLoading ? "Cotizando..." : quotes ? "Volver a cotizar" : "Cotizar paqueterías"}
                </Button>
              </div>

              {quotes && quotes.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">
                    Cotizado con {quotes.length} paquetería{quotes.length === 1 ? "" : "s"}, de más barata a más cara — el comprador ya pagó el envío al momento de la compra, esto es solo lo que cobraría Enviatodo.
                  </p>
                  {quotes.map((quote) => {
                    const isSelected =
                      selectedQuote?.providerId === quote.providerId &&
                      selectedQuote?.providerServiceId === quote.providerServiceId;
                    return (
                      <button
                        key={`${quote.providerId}-${quote.providerServiceId}`}
                        type="button"
                        onClick={() => setSelectedQuote(quote)}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                          isSelected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                        )}
                      >
                        <div>
                          <p className="font-medium">
                            {quote.carrier} — {quote.serviceName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {quote.viaTransport}
                            {quote.estimatedDate &&
                              ` · Estimado: ${new Date(quote.estimatedDate).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}`}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold">{formatCurrency(quote.amount)}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {quotes === null && (
                <p className="text-sm text-muted-foreground">
                  Cotiza primero para poder elegir la paquetería — la guía no se genera sin
                  comparar opciones antes.
                </p>
              )}

              {quotes && quotes.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Ninguna paquetería respondió con cotización en este momento — puedes generar la
                  guía con la paquetería predeterminada o volver a cotizar.
                </p>
              )}

              {quotes !== null && (
                <Button
                  type="button"
                  disabled={shipmentBusy || !packages || (quotes.length > 0 && !selectedQuote)}
                  className="w-fit"
                  onClick={generateShipment}
                >
                  {shipmentBusy
                    ? "Generando..."
                    : selectedQuote
                      ? `Generar guía con ${selectedQuote.carrier} (${formatCurrency(selectedQuote.amount)})`
                      : "Generar guía (paquetería predeterminada)"}
                </Button>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Disponible una vez que la orden esté pagada.
            </p>
          )}
        </CardContent>
      </Card>

      {order.returnRequest && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <SectionIcon icon={Undo2} index={1} />
              <div>
                <CardTitle>Solicitud de devolución</CardTitle>
                <CardDescription>
                  El comprador la mandó el {new Date(order.returnRequest.createdAt).toLocaleString("es-MX")}.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Badge
                variant={
                  order.returnRequest.status === "REJECTED"
                    ? "destructive"
                    : order.returnRequest.status === "APPROVED"
                      ? "default"
                      : "secondary"
                }
              >
                {RETURN_REQUEST_STATUS_LABEL[order.returnRequest.status]}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Motivo: <span className="text-foreground">{order.returnRequest.reason}</span>
            </p>

            {order.returnRequest.status === "PENDING" ? (
              canOperate ? (
                <div className="flex flex-wrap gap-3">
                  <Button type="button" onClick={() => setApproveReturnDialogOpen(true)} disabled={busy}>
                    Aprobar (reembolsar)
                  </Button>
                  <Button type="button" variant="outline" onClick={handleRejectReturn} disabled={busy}>
                    Rechazar
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Pendiente: la revisa el equipo de operación.
                </p>
              )
            ) : (
              <div className="text-sm text-muted-foreground">
                {order.returnRequest.resolutionNote && (
                  <p>Nota: {order.returnRequest.resolutionNote}</p>
                )}
                {order.returnRequest.refundMode && (
                  <p>Modo de reembolso: {REFUND_MODE_LABEL[order.returnRequest.refundMode]}</p>
                )}
                {order.returnRequest.resolvedAt && (
                  <p>Resuelta el {new Date(order.returnRequest.resolvedAt).toLocaleString("es-MX")}.</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <SectionIcon icon={Receipt} index={0} />
            <div>
              <CardTitle>Artículos</CardTitle>
              <CardDescription>
                {order.couponCode ? `Cupón aplicado: ${order.couponCode}` : "Sin cupón aplicado."}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="overflow-hidden rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14"></TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead>Talla</TableHead>
                  <TableHead>Cant.</TableHead>
                  <TableHead>Precio</TableHead>
                  <TableHead>Subtotal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="relative size-10 overflow-hidden rounded-md bg-muted">
                        {item.productImage && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.productImage}
                            alt={item.productName}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      {item.productName}
                      {item.madeToOrder && (
                        <Badge variant="secondary" className="ml-2 align-middle">
                          Sobre pedido
                        </Badge>
                      )}
                      <div className="text-xs font-normal text-muted-foreground">
                        {item.productSku}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {item.selections && item.selections.length > 0 ? (
                        <div className="flex flex-col gap-0.5">
                          {item.selections.map((selection) => (
                            <span key={selection.id} className="text-xs whitespace-nowrap">
                              {selection.componentName}: {selection.size}
                              {selection.color ? ` (${selection.color})` : ""}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <>
                          {item.size}
                          {item.color ? ` (${item.color})` : ""}
                        </>
                      )}
                      {canOperate && item.madeToOrder && VARIANT_CHANGE_ELIGIBLE_STATUSES.includes(order.status) && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          className="mt-1.5 flex"
                          onClick={() => setVariantItem(item)}
                        >
                          <Pencil className="size-3" />
                          Cambiar talla
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{item.quantity}</TableCell>
                    <TableCell>{formatCurrency(item.unitFinalPrice)}</TableCell>
                    <TableCell>{formatCurrency(item.lineTotal)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="ml-auto flex w-full max-w-56 flex-col gap-1 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotal)}</span>
            </div>
            {order.discountTotal > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>Descuento</span>
                <span>-{formatCurrency(order.discountTotal)}</span>
              </div>
            )}
            <div className="flex justify-between text-muted-foreground">
              <span>Envío</span>
              <span>{formatCurrency(order.shippingTotal)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-1 font-medium">
              <span>Total</span>
              <span>{formatCurrency(order.total)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <SectionIcon icon={StickyNote} index={1} />
            <div>
              <CardTitle>Notas internas</CardTitle>
              <CardDescription>
                Solo la ve el equipo — nunca el comprador. Útil para detalles de elaboración
                (ej. una petición especial que dio el cliente por teléfono).
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Textarea
            value={adminNotesDraft}
            onChange={(e) => setAdminNotesDraft(e.target.value)}
            placeholder="Sin notas todavía..."
            rows={4}
          />
          {order.adminNotesUpdatedAt && (
            <p className="text-xs text-muted-foreground">
              Última edición: {new Date(order.adminNotesUpdatedAt).toLocaleString("es-MX")}
            </p>
          )}
          <div className="flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={savingNotes || adminNotesDraft === (order.adminNotes ?? "")}
              onClick={() => setAdminNotesDraft(order.adminNotes ?? "")}
            >
              Descartar
            </Button>
            <Button
              type="button"
              disabled={savingNotes || adminNotesDraft === (order.adminNotes ?? "")}
              onClick={handleSaveAdminNotes}
            >
              {savingNotes ? "Guardando..." : "Guardar nota"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {order.variantChanges && order.variantChanges.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <SectionIcon icon={History} index={2} />
              <div>
                <CardTitle>Cambios de talla</CardTitle>
                <CardDescription>
                  Bitácora de correcciones hechas a esta orden — la clienta solo ve la talla final.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {order.variantChanges.map((change) => {
              const itemName =
                order.items.find((i) => i.id === change.orderItemId)?.productName ?? "Artículo";
              const describe = (size?: string | null, color?: string | null) =>
                `${size ?? "—"}${color ? ` (${color})` : ""}`;
              return (
                <div key={change.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                  <p className="font-medium">
                    {itemName}
                    {change.componentName ? ` — ${change.componentName}` : ""}:{" "}
                    {describe(change.previousSize, change.previousColor)} →{" "}
                    {describe(change.newSize, change.newColor)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{change.reason}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {new Date(change.createdAt).toLocaleString("es-MX")}
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {order.emailChanges && order.emailChanges.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <SectionIcon icon={Mail} index={0} />
              <div>
                <CardTitle>Historial de correo</CardTitle>
                <CardDescription>
                  Correcciones del correo del comprador — el correo anterior ya no sirve para
                  rastrear la orden.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {order.emailChanges.map((change) => (
              <div key={change.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                <p className="font-medium break-all">
                  {change.previousEmail} → {change.newEmail}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{change.reason}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {new Date(change.createdAt).toLocaleString("es-MX")}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {order.trackingChanges && order.trackingChanges.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <SectionIcon icon={Truck} index={2} />
              <div>
                <CardTitle>Historial de guía</CardTitle>
                <CardDescription>
                  Correcciones del número de guía — el cliente ve siempre la más reciente.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {order.trackingChanges.map((change) => (
              <div key={change.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                <p className="font-medium break-all">
                  {change.previousTrackingNumber ?? "Sin guía"} → {change.newTrackingNumber}
                </p>
                {change.previousCarrier !== change.newCarrier && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Paquetería: {change.previousCarrier ?? "—"} → {change.newCarrier ?? "—"}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-muted-foreground">{change.reason}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {new Date(change.createdAt).toLocaleString("es-MX")}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {order.emailResends && order.emailResends.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <SectionIcon icon={Send} index={3} />
              <div>
                <CardTitle>Reenvíos de correo</CardTitle>
                <CardDescription>
                  Cada vez que se reenvió al cliente el correo del estatus del pedido.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {order.emailResends.map((resend) => (
              <div key={resend.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                <p className="font-medium">
                  Correo «{RESEND_TEMPLATE_LABEL[resend.templateKey] ?? resend.templateKey}»
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground break-all">
                  Enviado a {resend.sentTo}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {new Date(resend.createdAt).toLocaleString("es-MX")}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      </div>

      <aside className="lg:sticky lg:top-6">
        <StatusGuideCard />
      </aside>
      </div>

      {variantItem && (
        <ChangeVariantDialog
          open
          onOpenChange={(next) => {
            if (!next) setVariantItem(null);
          }}
          order={order}
          item={variantItem}
          onChanged={(updated) => setOrder(updated)}
        />
      )}
      {canEditEmail && (
        <ChangeOrderEmailDialog
          open={emailDialogOpen}
          onOpenChange={setEmailDialogOpen}
          order={order}
          onChanged={(updated) => setOrder(updated)}
        />
      )}
      {canEditTracking && (
        <ChangeOrderTrackingDialog
          open={trackingDialogOpen}
          onOpenChange={setTrackingDialogOpen}
          order={order}
          onChanged={(updated) => setOrder(updated)}
        />
      )}
      <RefundDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        order={order}
        title={refundOnly ? "Reembolsar pedido" : "Cancelar orden"}
        description={
          refundOnly
            ? "El pedido ya salió: no se cancela, solo se devuelve dinero vía Stripe. Esta acción no se puede deshacer."
            : "Esta acción no se puede deshacer."
        }
        confirmLabel={refundOnly ? "Reembolsar" : "Cancelar orden"}
        destructive
        onConfirm={handleCancelConfirm}
      />
      <RefundDialog
        open={approveReturnDialogOpen}
        onOpenChange={setApproveReturnDialogOpen}
        order={order}
        title="Aprobar devolución"
        description="Se reembolsa vía Stripe y la solicitud queda marcada como aprobada."
        confirmLabel="Aprobar y reembolsar"
        defaultRefundMode="FULL_MINUS_SHIPPING"
        onConfirm={handleApproveReturnConfirm}
      />
    </div>
  );
}
