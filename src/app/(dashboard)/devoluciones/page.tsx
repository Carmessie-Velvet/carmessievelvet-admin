"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Undo2 } from "lucide-react";
import { orderService } from "@/services/order-service";
import { ApiError } from "@/lib/api-client";
import { formatCurrency } from "@/lib/format-currency";
import { formatDay, formatWhen, timeAgo } from "@/lib/format-date";
import { itemVariantLabel, wasPaid } from "@/lib/order-view";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusChip } from "@/components/ui/status-chip";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  REFUND_MODE_LABEL,
  type ApiOrder,
  type RefundMode,
  type ReturnRequestStatus,
} from "@/types/orders";
import { cn } from "@/lib/utils";

type Tab = "pending" | "resolved";

const RESOLVED_PAGE_SIZE = 10;

const DEFAULT_REFUND_MESSAGE =
  "Aprobamos tu devolución. El reembolso se refleja en tu tarjeta en unos días.";

/** El texto de apoyo de cada estatus de una solicitud ya resuelta. */
const RESOLVED_LABEL: Record<
  Exclude<ReturnRequestStatus, "PENDING">,
  { label: string; tone: "green" | "neutral" | "blue" }
> = {
  APPROVED: { label: "Aprobada y reembolsada", tone: "green" },
  REJECTED: { label: "Rechazada", tone: "neutral" },
  RESOLVED: { label: "Concluida", tone: "blue" },
};

type Action = "refund" | "reject" | "close";

const ACTIONS: { key: Action; label: string }[] = [
  { key: "refund", label: "Reembolsar" },
  { key: "reject", label: "Rechazar" },
  { key: "close", label: "Concluir" },
];

/** Las solicitudes por responder, ya con su detalle — `returnRequest` no viene poblado en el listado (ni filtrado), hay que pedir cada orden. */
async function fetchPending(): Promise<ApiOrder[]> {
  const list = await orderService.getReturnRequests("PENDING");
  return Promise.all(list.map((o) => orderService.getOrder(o.id)));
}

/** El índice del historial: aprobadas, rechazadas y concluidas, de la más reciente a la más vieja (sin motivo: eso se pide por página). */
async function fetchResolvedIndex(): Promise<ApiOrder[]> {
  const [approved, rejected, closed] = await Promise.all([
    orderService.getReturnRequests("APPROVED"),
    orderService.getReturnRequests("REJECTED"),
    // Una API anterior a «concluir» rechaza este filtro: sin él, el resto del historial sigue sirviendo.
    orderService.getReturnRequests("RESOLVED").catch(() => [] as ApiOrder[]),
  ]);
  return [...approved, ...rejected, ...closed].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

/**
 * Devoluciones (rediseño 2026-12): a la izquierda la lista de solicitudes, a
 * la derecha lo que escribió la clienta completo, el pedido y cómo
 * resolverla. «Por responder» es la cola de hoy; «Resueltas» es el historial
 * (aprobadas, rechazadas y concluidas), con el detalle de cada una pedido solo
 * para la página que se ve — la API no trae el motivo dentro del listado.
 *
 * Tres salidas para una solicitud: reembolsar, rechazar o concluir
 * (2026-12-10), para la que el equipo ya arregló con la clienta por WhatsApp
 * o teléfono — se cierra sin reembolso ni rechazo y a ella le llega un correo
 * de trámite concluido.
 *
 * Todavía sin fotos de la clienta ni resultados de cambio o arreglo: eso
 * necesita cambios en la API (ver el plan del rediseño).
 */
export default function ReturnRequestsPage() {
  const router = useRouter();
  const { confirm } = useConfirmDialog();

  const [tab, setTab] = useState<Tab>("pending");
  const [pending, setPending] = useState<ApiOrder[] | null>(null);
  // Índice del historial: solo los datos del listado (sin motivo), de más reciente a más vieja.
  const [resolvedIndex, setResolvedIndex] = useState<ApiOrder[] | null>(null);
  // Detalle completo (con la solicitud) de las órdenes ya pedidas.
  const [details, setDetails] = useState<Record<string, ApiOrder>>({});
  const [paidByEmail, setPaidByEmail] = useState<Map<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [resolvedPage, setResolvedPage] = useState(1);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [now] = useState(() => new Date());

  const handleError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(fallback);
    },
    [router]
  );

  const applyLoaded = useCallback(([full, index]: [ApiOrder[], ApiOrder[]]) => {
    setDetails((prev) => ({ ...prev, ...Object.fromEntries(full.map((o) => [o.id, o])) }));
    setPending(full);
    setResolvedIndex(index);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchPending(), fetchResolvedIndex()])
      .then((loaded) => {
        if (!cancelled) applyLoaded(loaded);
      })
      .catch((err: unknown) => {
        if (!cancelled) handleError(err, "No se pudieron cargar las devoluciones.");
      });
    // El historial de compras de la clienta es un extra: si falla, se omite.
    orderService
      .getOrders()
      .then((all) => {
        if (cancelled) return;
        const map = new Map<string, number>();
        for (const o of all) {
          if (!wasPaid(o) || !o.email) continue;
          const key = o.email.toLowerCase();
          map.set(key, (map.get(key) ?? 0) + 1);
        }
        setPaidByEmail(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [applyLoaded, handleError]);

  const resolvedPageItems = useMemo(
    () => (resolvedIndex ?? []).slice((resolvedPage - 1) * RESOLVED_PAGE_SIZE, resolvedPage * RESOLVED_PAGE_SIZE),
    [resolvedIndex, resolvedPage]
  );
  const resolvedPages = Math.max(1, Math.ceil((resolvedIndex?.length ?? 0) / RESOLVED_PAGE_SIZE));

  // Pide el detalle solo de las resueltas de la página que se ve.
  const missingIds = useMemo(
    () => (tab === "resolved" ? resolvedPageItems.filter((o) => !details[o.id]).map((o) => o.id) : []),
    [tab, resolvedPageItems, details]
  );
  const missingKey = missingIds.join(",");
  useEffect(() => {
    if (!missingKey) return;
    let cancelled = false;
    // Un indicador de carga del propio efecto, no un estado derivado.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingDetails(true);
    Promise.all(missingKey.split(",").map((id) => orderService.getOrder(id)))
      .then((full) => {
        if (cancelled) return;
        setDetails((prev) => ({ ...prev, ...Object.fromEntries(full.map((o) => [o.id, o])) }));
      })
      .catch((err: unknown) => {
        if (!cancelled) handleError(err, "No se pudo cargar el detalle de las devoluciones.");
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });
    return () => {
      cancelled = true;
    };
  }, [missingKey, handleError]);

  const list: ApiOrder[] =
    tab === "pending" ? (pending ?? []) : resolvedPageItems.map((o) => details[o.id] ?? o);
  const listReady = tab === "pending" ? pending !== null : resolvedIndex !== null;
  const current = list.find((o) => o.id === selectedId) ?? (selectedId === null ? list[0] : undefined);
  const currentDetail = current ? details[current.id] : undefined;

  function switchTab(next: Tab) {
    setTab(next);
    setSelectedId(null);
  }

  async function afterResolved() {
    setSelectedId(null);
    const previousIds = (pending ?? []).map((o) => o.id);
    try {
      const [full, index] = await Promise.all([fetchPending(), fetchResolvedIndex()]);
      // Las que acaban de resolverse ya no son lo que se guardó cuando estaban
      // pendientes: se descarta ese detalle para que se vuelva a pedir.
      const stillPending = new Set(full.map((o) => o.id));
      setDetails((prev) => {
        const next = { ...prev };
        for (const id of previousIds) if (!stillPending.has(id)) delete next[id];
        return next;
      });
      applyLoaded([full, index]);
    } catch (err) {
      handleError(err, "No se pudieron actualizar las devoluciones.");
    }
  }

  const pendingCount = pending?.length ?? 0;
  const resolvedCount = resolvedIndex?.length ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Devoluciones" subtitle="Lee todo lo que escribió la clienta y responde sin salir de aquí." />

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["pending", `Por responder · ${pendingCount}`],
            ["resolved", `Resueltas · ${resolvedCount}`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => switchTab(key)}
            className={cn(
              "h-9 rounded-full border px-3.5 text-[13px] font-bold transition-colors md:h-8",
              tab === key
                ? "border-primary bg-primary text-primary-foreground"
                : key === "pending" && pendingCount > 0
                  ? "border-chip-red bg-chip-red text-chip-red-fg"
                  : "border-line bg-card hover:bg-muted"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {!listReady && !error && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {listReady && list.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card py-16 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Undo2 className="size-5" />
          </span>
          <div>
            <p className="text-sm font-bold">
              {tab === "pending" ? "No hay solicitudes por responder" : "Todavía no hay devoluciones resueltas"}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {tab === "pending"
                ? "Van a aparecer aquí en cuanto una clienta pida devolver un pedido."
                : "Cuando respondas una solicitud, queda guardada aquí."}
            </p>
          </div>
        </div>
      )}

      {listReady && list.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[340px_1fr] md:items-start">
          {/* Lista */}
          <div className={cn("flex flex-col gap-3", selectedId && "hidden md:flex")}>
            {list.map((order) => {
              const rr = order.returnRequest;
              const age = rr ? timeAgo(rr.createdAt, now) : null;
              const on = current?.id === order.id;
              const resolvedStatus = rr && rr.status !== "PENDING" ? RESOLVED_LABEL[rr.status] : null;
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedId(order.id)}
                  className={cn(
                    "flex flex-col gap-1 rounded-2xl border-2 bg-card p-3.5 text-left transition-colors",
                    on ? "border-primary" : "border-border hover:border-line"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold">{order.orderNumber}</span>
                    {resolvedStatus ? (
                      <StatusChip tone={resolvedStatus.tone} className="px-2.5 py-0 text-[11px]">
                        {resolvedStatus.label}
                      </StatusChip>
                    ) : age ? (
                      <span
                        className={cn("text-xs font-bold", age.days >= 2 ? "text-chip-red-fg" : "text-muted-foreground")}
                      >
                        {age.label}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm font-bold">{order.shippingAddress?.fullName ?? order.customerName ?? "—"}</p>
                  {rr ? (
                    <p className="line-clamp-2 text-[13px] text-muted-foreground">{rr.reason}</p>
                  ) : (
                    <p className="text-[13px] text-muted-foreground">Cargando…</p>
                  )}
                  <p className="text-xs font-semibold text-muted-foreground">{formatCurrency(order.total)}</p>
                </button>
              );
            })}

            {tab === "resolved" && resolvedPages > 1 && (
              <div className="flex items-center justify-between gap-2 pt-1 text-[13px] text-muted-foreground">
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1 md:h-8"
                  disabled={resolvedPage <= 1}
                  onClick={() => {
                    setResolvedPage(resolvedPage - 1);
                    setSelectedId(null);
                  }}
                >
                  <ChevronLeft className="size-4" />
                  Anterior
                </Button>
                <span>
                  {resolvedPage} de {resolvedPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1 md:h-8"
                  disabled={resolvedPage >= resolvedPages}
                  onClick={() => {
                    setResolvedPage(resolvedPage + 1);
                    setSelectedId(null);
                  }}
                >
                  Siguiente
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            )}
          </div>

          {/* Detalle */}
          <div className={cn("min-w-0", !selectedId && "hidden md:block")}>
            {current && currentDetail?.returnRequest ? (
              <ReturnDetail
                key={current.id}
                order={currentDetail}
                orderCount={currentDetail.email ? (paidByEmail?.get(currentDetail.email.toLowerCase()) ?? null) : null}
                onBack={() => setSelectedId(null)}
                onResolved={afterResolved}
                confirm={confirm}
              />
            ) : (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                {loadingDetails || current ? <Loader2 className="size-5 animate-spin" /> : null}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ReturnDetail({
  order,
  orderCount,
  onBack,
  onResolved,
  confirm,
}: {
  order: ApiOrder;
  /** Cuántos pedidos pagados lleva esta clienta (con este correo), `null` si no se pudo saber. */
  orderCount: number | null;
  onBack: () => void;
  onResolved: () => Promise<void>;
  confirm: ReturnType<typeof useConfirmDialog>["confirm"];
}) {
  const rr = order.returnRequest!;
  const item = order.items[0];
  const isPending = rr.status === "PENDING";
  const net = Math.max(0, order.total - order.shippingTotal);
  const subtotalLabel = `${formatCurrency(order.subtotal - order.discountTotal)} + ${formatCurrency(order.shippingTotal)} de envío`;

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex h-8 w-fit items-center gap-1 text-[13px] font-bold text-primary hover:underline md:hidden"
      >
        <ArrowLeft className="size-4" />
        Devoluciones
      </button>

      <Card className="gap-3 px-4 py-4 md:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-black tracking-tight md:text-xl">
              {order.orderNumber} · {order.shippingAddress?.fullName ?? order.customerName ?? "—"}
            </h2>
            <p className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-muted-foreground">
              <span className="break-all">{order.email}</span>
              <span className="whitespace-nowrap">· {order.shippingAddress?.phone ?? "—"}</span>
            </p>
          </div>
          <Link
            href={`/ordenes/${order.id}`}
            className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg border border-line bg-card px-3 text-[13px] font-semibold hover:bg-muted md:h-8"
          >
            Ver la orden
          </Link>
        </div>

        <div>
          <p className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
            Lo que escribió, completo
          </p>
          <p className="mt-2 rounded-xl bg-muted/50 px-3.5 py-3 text-sm leading-relaxed whitespace-pre-wrap md:px-4 md:text-[15px]">
            {rr.reason}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
          {item && (
            <div className="flex items-center gap-3 rounded-xl border border-border p-3">
              <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted md:size-14">
                {item.productImage && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.productImage} alt={item.productName} className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 text-sm">
                <p className="truncate font-bold">
                  {item.productName}
                  {order.items.length > 1 ? ` +${order.items.length - 1}` : ""}
                </p>
                <p className="truncate text-muted-foreground">{itemVariantLabel(item)}</p>
                <p className="text-xs text-muted-foreground">{subtotalLabel}</p>
              </div>
            </div>
          )}
          <dl className="flex flex-col gap-1 text-[13px] md:text-sm">
            {order.paidAt && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Pagado</dt>
                <dd className="font-bold">{formatDay(order.paidAt)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Pidió devolución</dt>
              <dd className="font-bold">{formatDay(rr.createdAt)}</dd>
            </div>
            {orderCount !== null && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Historial</dt>
                <dd className="font-bold">{orderCount <= 1 ? "Primer pedido" : `${orderCount} pedidos pagados`}</dd>
              </div>
            )}
          </dl>
        </div>
      </Card>

      {isPending ? (
        <ResolvePanel order={order} net={net} onResolved={onResolved} confirm={confirm} />
      ) : (
        <Card className="gap-2 px-4 py-4 md:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-black">Cómo se resolvió</h3>
            <StatusChip tone={RESOLVED_LABEL[rr.status as Exclude<ReturnRequestStatus, "PENDING">].tone}>
              {RESOLVED_LABEL[rr.status as Exclude<ReturnRequestStatus, "PENDING">].label}
            </StatusChip>
          </div>
          <div className="text-sm text-muted-foreground">
            {rr.status === "RESOLVED" && (
              <p>Se resolvió con la clienta por otro medio, sin reembolso. Se le avisó por correo que quedó concluida.</p>
            )}
            {rr.resolutionNote && (
              <p>
                <span className="font-bold text-foreground">
                  {rr.status === "RESOLVED" ? "Mensaje que recibió: " : "Respuesta: "}
                </span>
                {rr.resolutionNote}
              </p>
            )}
            {rr.refundMode && (
              <p>
                <span className="font-bold text-foreground">Reembolso: </span>
                {REFUND_MODE_LABEL[rr.refundMode]}
                {rr.refundedAmount ? ` · ${formatCurrency(rr.refundedAmount)}` : ""}
              </p>
            )}
            {rr.resolvedAt && <p>Resuelta el {formatWhen(rr.resolvedAt)}</p>}
          </div>
        </Card>
      )}
    </div>
  );
}

function ResolvePanel({
  order,
  net,
  onResolved,
  confirm,
}: {
  order: ApiOrder;
  net: number;
  onResolved: () => Promise<void>;
  confirm: ReturnType<typeof useConfirmDialog>["confirm"];
}) {
  const [action, setAction] = useState<Action>("refund");
  const [mode, setMode] = useState<RefundMode>("FULL_MINUS_SHIPPING");
  const [amount, setAmount] = useState("");
  const [messages, setMessages] = useState<Record<Action, string>>({
    refund: DEFAULT_REFUND_MESSAGE,
    reject: "",
    close: "",
  });
  const [busy, setBusy] = useState(false);

  const message = messages[action];
  const partial = Number(amount);
  const refundAmount = mode === "FULL" ? order.total : mode === "FULL_MINUS_SHIPPING" ? net : partial;
  const refundOk = mode !== "PARTIAL" || (amount !== "" && partial > 0 && partial <= order.total);

  async function submit() {
    // Al concluir, el mensaje es opcional.
    if (action !== "close" && !message.trim()) {
      toast.error(action === "refund" ? "Escribe el motivo del reembolso." : "Escribe por qué se rechaza.");
      return;
    }

    if (action === "refund") {
      if (!refundOk) {
        toast.error("Ingresa un monto válido (no mayor al total de la orden).");
        return;
      }
      const ok = await confirm({
        title: `¿Reembolsar ${formatCurrency(refundAmount)}?`,
        description: "Se devuelve por Stripe y la solicitud queda aprobada. No se puede deshacer.",
        confirmLabel: `Reembolsar ${formatCurrency(refundAmount)}`,
        cancelLabel: "Volver",
      });
      if (!ok) return;
    }

    setBusy(true);
    try {
      if (action === "refund") {
        await orderService.cancelOrder(order.id, message.trim(), {
          refundMode: mode,
          amount: mode === "PARTIAL" ? partial : undefined,
        });
        toast.success("Devolución aprobada y reembolsada.");
      } else if (action === "reject") {
        await orderService.rejectReturnRequest(order.id, message.trim());
        toast.success("Solicitud rechazada. Se le avisó por correo.");
      } else {
        await orderService.resolveReturnRequest(order.id, message.trim() || undefined);
        toast.success("Solicitud concluida. Se le avisó por correo.");
      }
      await onResolved();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : action === "refund"
            ? "No se pudo aprobar la devolución."
            : action === "reject"
              ? "No se pudo rechazar la solicitud."
              : "No se pudo concluir la solicitud."
      );
    } finally {
      setBusy(false);
    }
  }

  const MODES: { key: RefundMode; label: string }[] = [
    { key: "FULL_MINUS_SHIPPING", label: `Menos envío · ${formatCurrency(net)}` },
    { key: "FULL", label: `Total · ${formatCurrency(order.total)}` },
    { key: "PARTIAL", label: "Otra cantidad" },
  ];

  return (
    <Card className="gap-3 px-4 py-4 md:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-black">¿Cómo la resuelves?</h3>
        <div className="inline-flex gap-1 rounded-lg bg-muted p-1">
          {ACTIONS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={action === key}
              onClick={() => setAction(key)}
              className={cn(
                "h-8 rounded-md px-3 text-[13px] font-bold whitespace-nowrap transition-colors md:px-3.5",
                action === key
                  ? key === "reject"
                    ? "bg-card text-destructive shadow-sm"
                    : "bg-card text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {action === "refund" && (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-bold">Cuánto devolver</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {MODES.map((m) => (
              <label
                key={m.key}
                className={cn(
                  "flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px]",
                  mode === m.key ? "border-primary bg-chip-plum/40 font-bold" : "border-border"
                )}
              >
                <input
                  type="radio"
                  name="refund-mode"
                  className="accent-primary"
                  checked={mode === m.key}
                  onChange={() => setMode(m.key)}
                />
                {m.label}
              </label>
            ))}
          </div>
          {mode === "PARTIAL" && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="refund-amount" className="text-xs font-semibold text-muted-foreground">
                Monto (MXN), máximo {formatCurrency(order.total)}
              </label>
              <Input
                id="refund-amount"
                type="number"
                min={0}
                max={order.total}
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="200.00"
                className="h-10 max-w-48 md:h-9"
              />
            </div>
          )}
        </div>
      )}

      {action === "close" && (
        <p className="text-[13px] text-muted-foreground">
          Para cuando ya lo arreglaron con la clienta por WhatsApp, teléfono o en persona. Se cierra sin reembolso ni
          rechazo.
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="resolve-message" className="text-[13px] font-bold">
          {action === "refund"
            ? "Motivo del reembolso"
            : action === "reject"
              ? "Por qué se rechaza (lo lee la clienta)"
              : "Mensaje para la clienta (opcional, va en el correo)"}
        </label>
        <Textarea
          id="resolve-message"
          rows={2}
          value={message}
          onChange={(e) => setMessages((prev) => ({ ...prev, [action]: e.target.value }))}
          placeholder={
            action === "reject"
              ? "Ej. Está fuera del plazo de devolución."
              : action === "close"
                ? "Ej. Hicimos el cambio de talla que acordamos por WhatsApp."
                : undefined
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="button"
          variant={action === "reject" ? "destructive" : "default"}
          className="h-10 px-5 font-extrabold md:h-9"
          disabled={busy}
          onClick={submit}
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {action === "refund"
            ? `Reembolsar${refundOk ? ` ${formatCurrency(refundAmount)}` : ""}`
            : action === "reject"
              ? "Rechazar solicitud"
              : "Concluir trámite"}
        </Button>
        <p className="text-xs text-muted-foreground">
          {action === "refund"
            ? "Se devuelve por Stripe. No se puede deshacer."
            : action === "reject"
              ? "Se le avisa por correo. La orden no cambia."
              : "Le llega un correo de que su trámite quedó concluido. La orden no cambia."}
        </p>
      </div>
    </Card>
  );
}
