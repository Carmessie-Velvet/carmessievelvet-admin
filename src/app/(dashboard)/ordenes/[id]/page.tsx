"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Loader2,
  Mail,
  Pencil,
  Printer,
  RefreshCw,
  Send,
  Undo2,
} from "lucide-react";
import { orderService } from "@/services/order-service";
import { enviatodoService } from "@/services/enviatodo-service";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { canOperateOrders } from "@/lib/nav-access";
import { dueInfo } from "@/lib/lead-time";
import { channelLabel, itemVariantLabel, parseOrderNotes, shippingKindLabel, shippingPending, TRANSFER_OPEN_STATUSES, wasPaid } from "@/lib/order-view";
import { formatPhone } from "@/lib/conversation-view";
import { buildOrderTimeline } from "@/lib/order-timeline";
import { useOrderNeighbors } from "@/hooks/use-order-neighbors";
import { Textarea } from "@/components/ui/textarea";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { TransferOrderCard } from "@/components/orders/TransferOrderCard";
import { ShipmentGroupCard } from "@/components/orders/ShipmentGroupCard";
import { guideComesFromBase, pendingGroupOrders } from "@/lib/shipment-group";
import { RefundDialog, type RefundPayload } from "@/components/orders/RefundDialog";
import { ChangeVariantDialog } from "@/components/orders/ChangeVariantDialog";
import { ChangeOrderEmailDialog } from "@/components/orders/ChangeOrderEmailDialog";
import { ChangeOrderTrackingDialog } from "@/components/orders/ChangeOrderTrackingDialog";
import { OrderProgress } from "@/components/orders/OrderProgress";
import { OrderStatusChip } from "@/components/orders/OrderStatusChip";
import { RepeatCustomerNote } from "@/components/orders/RepeatCustomerNote";
import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { formatCurrency } from "@/lib/format-currency";
import {
  CANCELLABLE_STATUSES,
  isAutomatedShipping,
  NEXT_MANUAL_STATUS,
  ORDER_STATUS_LABEL,
  REFUND_MODE_LABEL,
  RESEND_EMAIL_ROLES,
  resendEmailLabelFor,
  RETURN_REQUEST_STATUS_LABEL,
  TRACKING_CHANGE_ELIGIBLE_STATUSES,
  TRACKING_CHANGE_ROLES,
  VARIANT_CHANGE_ELIGIBLE_STATUSES,
  type ApiAdminOrderShipment,
  type ApiOrder,
  type OrderItem,
  type OrderStatus,
} from "@/types/orders";
import type { OrdersNavItem } from "@/lib/orders-nav";
import type { ApiEnviatodoPackage, ApiShipmentQuote } from "@/types/shipping";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/status-chip";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

const STEP_INDEX: Partial<Record<OrderStatus, number>> = {
  PAID: 0,
  PROCESSING: 1,
  SHIPPED: 2,
  DELIVERED: 3,
};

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
 * Qué significa cada paso, en español llano. Es el mismo ciclo que explicó el
 * equipo de backend: «en proceso» es trabajo humano (armar, revisar, empacar);
 * en Express generar la guía mueve la orden sola y de ahí en adelante el
 * estatus lo mueve Estafeta; en Estándar todo es a mano y «Enviada» es el
 * último paso real.
 */
const STATUS_GUIDE: { title: string; body: string }[] = [
  {
    title: "Pagada",
    body: "La clienta ya pagó. Es momento de empezar a preparar el pedido (las piezas sobre pedido se elaboran desde aquí).",
  },
  {
    title: "En proceso",
    body: "Estás armando el pedido: se hace, se revisa y se empaca. En Express genera la guía y pasa sola a En proceso; en Estándar avanza el estado a mano.",
  },
  {
    title: "Guía generada (solo Express)",
    body: "Ya existe la guía de Estafeta. Descarga el PDF, imprímelo y entrega el paquete. De aquí en adelante avanza solo; hay un botón manual de respaldo.",
  },
  {
    title: "Enviada y Entregada",
    body: "En Express lo actualiza el sistema según Estafeta (puede tardar hasta 30 min). En Estándar el último paso es Enviada; Entregada es opcional, cuando te confirmen que llegó.",
  },
  {
    title: "Cancelada o Reembolsada",
    body: "Cancelada es una orden que se canceló sin estar pagada. Si ya estaba pagada, al cancelarla o reembolsarla queda como Reembolsada o Reembolso parcial.",
  },
];

function StatusGuideCard() {
  const [open, setOpen] = useState(false);
  return (
    <Card className="gap-0 px-4 py-2 md:px-5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-9 w-full items-center justify-between gap-3 text-left text-sm font-extrabold"
      >
        ¿Qué significa cada paso?
        <span className="text-lg leading-none text-muted-foreground">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-3">
          {STATUS_GUIDE.map((item) => (
            <div key={item.title}>
              <p className="text-sm font-bold">{item.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.body}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function SectionCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("gap-3 px-4 py-4 md:px-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-black">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[13px] text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function OrderDetail({ orderId }: { orderId: string }) {
  const router = useRouter();
  const { prompt, confirm } = useConfirmDialog();
  const { user } = useAuth();
  // Atención al cliente (`SUPPORT`) solo ve la orden, reenvía el correo, deja
  // notas y descarga la guía: sin estatus, cancelar/reembolsar, guías nuevas,
  // tallas ni devoluciones, y sin pedirle a la API lo que ese rol no puede ver
  // (paquetes de Enviatodo, la vista del envío con el costo real). La API
  // responde 403 a todo eso de todos modos; esto evita ofrecer de más.
  const canOperate = canOperateOrders(user?.roles ?? []);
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
  const neighbors = useOrderNeighbors(orderId);
  const [pendingNav, setPendingNav] = useState<string | null>(null);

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
      .getOrder(orderId)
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
  }, [orderId, router]);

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

  async function handleCloseReturn() {
    if (!order) return;
    const note = await prompt({
      title: "Concluir la solicitud",
      description:
        "Para cuando ya lo resolvieron con la clienta por otro medio. No se reembolsa ni se rechaza; le llega un correo de que su trámite quedó concluido.",
      placeholder: "Mensaje para la clienta (opcional, va en el correo)",
      confirmLabel: "Concluir trámite",
      cancelLabel: "Volver",
    });
    if (note === null) return;

    setBusy(true);
    try {
      const updated = await orderService.resolveReturnRequest(order.id, note.trim() || undefined);
      setOrder(updated);
      toast.success("Solicitud concluida. Se le avisó por correo.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo concluir la solicitud.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAdminNotes(): Promise<boolean> {
    if (!order) return false;
    setSavingNotes(true);
    try {
      const trimmed = adminNotesDraft.trim();
      const updated = await orderService.updateAdminNotes(order.id, trimmed || null);
      setOrder(updated);
      setAdminNotesDraft(updated.adminNotes ?? "");
      toast.success("Nota interna actualizada.");
      return true;
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar la nota.");
      return false;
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
    order.paymentMode === "TRANSFER" && TRANSFER_OPEN_STATUSES.includes(order.status);
  const showManualAdvance = canOperate && Boolean(next) && !automated;
  // Lo que ya se cobró de un apartado abierto: total (+ recargo) menos lo que aún se debe.
  const approvedPaid =
    order.balanceDue != null ? Math.max(0, order.total + (order.lateFee ?? 0) - order.balanceDue) : 0;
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

  const stepIndex = STEP_INDEX[order.status] ?? -1;
  const unpaid = order.status === "PENDING";
  const off =
    order.status === "CANCELLED" ||
    order.status === "REFUNDED" ||
    order.status === "PARTIALLY_REFUNDED";
  const paid = wasPaid(order);
  const pendingReturn = order.returnRequest?.status === "PENDING";
  const due = dueInfo(order);
  const notesInfo = parseOrderNotes(order);
  const buyerNotes = notesInfo.lines.filter((l) => l.kind === "buyer");
  const systemNotes = notesInfo.lines.filter((l) => l.kind === "system");
  const timeline = buildOrderTimeline(order);
  const notesDirty = adminNotesDraft !== (order.adminNotes ?? "");
  // Envío conjunto: un pedido unido no genera guía (sale desde el base) y el base
  // espera a que todos los del paquete estén pagados.
  const guideBase = guideComesFromBase(order);
  const groupPending = pendingGroupOrders(order);
  const groupBlocksGuide = Boolean(guideBase) || groupPending.length > 0;
  const showQuoteTools =
    canOperate &&
    automated &&
    !order.shipment &&
    !guideBase &&
    SHIPMENT_ELIGIBLE_STATUSES.includes(order.status);
  const canDownloadGuide = Boolean(order.shipment);
  const carrierLabel = order.carrier ?? (automated ? "Estafeta" : "Correos de México");
  // Un apartado aún no tiene método de envío (la clienta lo elige al liquidar): ni chip de paquetería, ni guía, ni costo de envío.
  const noShippingYet = shippingPending(order);
  const shipName = noShippingYet ? shippingKindLabel(order) : `${shippingKindLabel(order)} · ${carrierLabel}`;
  const cancelLabel = unpaid
    ? "Cancelar orden…"
    : stepIndex >= 0 && stepIndex < 2
      ? "Cancelar orden y reembolsar…"
      : "Reembolsar…";
  const dueClass = due
    ? due.tone === "late"
      ? "text-chip-red-fg"
      : due.tone === "soon"
        ? "text-chip-amber-fg"
        : "text-muted-foreground"
    : "";

  function goTo(target: OrdersNavItem | null) {
    if (!target) return;
    if (notesDirty) {
      setPendingNav(target.id);
      return;
    }
    router.push(`/ordenes/${target.id}`);
  }

  async function saveAndGo() {
    const target = pendingNav;
    if (!target) return;
    const ok = await handleSaveAdminNotes();
    if (ok) {
      setPendingNav(null);
      router.push(`/ordenes/${target}`);
    }
  }

  function copyAddress() {
    const a = order!.shippingAddress;
    if (!a) return;
    const text = [
      a.fullName,
      `${a.street} ${a.extNumber}${a.intNumber ? `, Int. ${a.intNumber}` : ""}, ${a.suburb}`,
      `${a.city}, ${a.state ?? a.stateCode} ${a.postalCode}`,
      a.reference ? `Ref.: ${a.reference}` : "",
      `Tel. ${a.phone}`,
    ]
      .filter(Boolean)
      .join("\n");
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success("Dirección copiada."))
      .catch(() => toast.error("No se pudo copiar la dirección."));
  }

  // ---- Tarjeta de «siguiente paso» ---------------------------------------
  type NextKind = "dark" | "light" | "alert";
  let nextKind: NextKind = "light";
  let nextKicker = "Siguiente paso";
  let nextTitle = "";
  let nextBody = "";

  if (unpaid) {
    nextKind = "alert";
    nextKicker = "Todavía no";
    nextTitle = "No la prepares: el pago no ha entrado";
    nextBody =
      "La compradora puede volver a intentar el pago. Cuando pague, la orden pasa sola a “Pagada”.";
  } else if (off) {
    nextKicker = "Esta orden ya está en un estado final";
    nextTitle = ORDER_STATUS_LABEL[order.status];
    nextBody = [
      order.cancellationReason ? `Motivo: ${order.cancellationReason}.` : "",
      order.refundedAmount > 0
        ? `Se reembolsaron ${formatCurrency(order.refundedAmount)} de ${formatCurrency(order.total)}.`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  } else if (pendingReturn) {
    nextKicker = "Por responder";
    nextTitle = "Pidió una devolución";
    nextBody = canOperate
      ? "Revisa el motivo en la solicitud y respóndele. No hace falta marcar la orden como entregada."
      : "La revisa el equipo de operación.";
  } else if (automated) {
    if (guideBase && (order.status === "PAID" || order.status === "PROCESSING")) {
      nextKind = "light";
      nextTitle = `La guía sale con ${guideBase.orderNumber}`;
      nextBody = `Este pedido viaja en el paquete de ${guideBase.orderNumber}: genera la guía desde ese pedido y aquí se refleja sola.`;
    } else if (order.status === "PAID" || (order.status === "PROCESSING" && !order.shipment)) {
      nextKind = canOperate ? "dark" : "light";
      nextTitle = canOperate ? "Cuando esté cosida, genera la guía" : "Todavía no hay guía";
      nextBody = canOperate
        ? groupPending.length > 0
          ? `Falta que se pague ${groupPending.map((l) => l.orderNumber).join(", ")} para enviar todo junto. Cuando esté pagado genera la guía, o sepáralo del envío en la tarjeta «Envío conjunto».`
          : "Primero cotiza y elige paquetería. La clienta ya pagó el envío: el precio de abajo es lo que Enviatodo te cobra a ti. Al generarla, la orden pasa sola a “En proceso”."
        : "La genera el equipo de operación.";
    } else if (order.status === "PROCESSING") {
      nextKind = "dark";
      nextTitle = canOperate ? "Imprime la guía y entrega el paquete" : "La guía ya está lista";
      nextBody =
        "No marques nada: cuando Estafeta lo escanee, la orden pasa sola a “Enviada” (se revisa cada 30 min).";
    } else if (order.status === "SHIPPED") {
      nextKicker = "En camino";
      nextTitle = "No tienes que hacer nada";
      nextBody = "Estafeta actualiza el estado hasta que se entregue.";
    }
  } else {
    if (order.status === "PAID") {
      nextKind = canOperate ? "dark" : "light";
      nextTitle = canOperate ? "Márcala “En proceso” al empezarla" : "Pagada, sin empezar";
      nextBody = canOperate
        ? "En Estándar todo es manual. No se genera guía automática."
        : "Los cambios de estado los hace el equipo de operación.";
    } else if (order.status === "PROCESSING") {
      nextKind = canOperate ? "dark" : "light";
      nextTitle = canOperate ? "Lleva el paquete a Correos y captura el número" : "En proceso";
      nextBody = canOperate
        ? "La clienta recibe el correo “Enviado” con ese número."
        : "La envía el equipo de operación.";
    } else if (order.status === "SHIPPED") {
      nextKicker = "En camino";
      nextTitle = canOperate ? "No tienes nada pendiente" : `Enviada por ${carrierLabel}`;
      nextBody = canOperate
        ? `Enviada${order.trackingNumber ? ` con el número ${order.trackingNumber}` : ""} por ${carrierLabel}. Márcala entregada solo si te confirman que llegó. La compradora puede pedir devolución sin que la marques.`
        : order.trackingNumber
          ? `Número ${order.trackingNumber}.`
          : "";
    }
  }
  if (order.status === "DELIVERED" && !pendingReturn) {
    nextKicker = "Terminada";
    nextTitle = "Entregada";
    nextBody = canOperate
      ? "Nada pendiente. Desde aquí ya no se cancela: solo se puede reembolsar."
      : "Nada pendiente.";
  }

  const onDark = nextKind === "dark";
  const nextInput = cn("max-w-64", onDark && "border-white/30 bg-white text-foreground");
  const primaryBtn = cn(
    "h-10 gap-1.5 px-4 font-extrabold md:h-9",
    onDark && "bg-white text-primary hover:bg-white/90"
  );
  const renderItemVariant = (item: OrderItem) =>
    item.selections && item.selections.length > 0 ? (
      <div className="flex flex-col gap-0.5">
        {item.selections.map((selection) => (
          <span key={selection.id} className="text-xs whitespace-nowrap">
            {selection.componentName}: {selection.size}
            {selection.color ? ` (${selection.color})` : ""}
          </span>
        ))}
      </div>
    ) : (
      itemVariantLabel(item)
    );
  const renderChangeSize = (item: OrderItem) =>
    canOperate && item.madeToOrder && VARIANT_CHANGE_ELIGIBLE_STATUSES.includes(order.status) ? (
      <Button type="button" variant="outline" size="xs" className="mt-1.5 flex" onClick={() => setVariantItem(item)}>
        <Pencil className="size-3" />
        Cambiar talla
      </Button>
    ) : null;
  const navBtn =
    "inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-line bg-card px-2 text-[13px] font-bold whitespace-nowrap hover:bg-muted disabled:cursor-default disabled:opacity-40 disabled:hover:bg-card";
  const manualFallback =
    canOperate && automated && Boolean(next) && (order.status === "PROCESSING" || order.status === "SHIPPED");

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 md:gap-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/ordenes"
          className="inline-flex h-8 min-w-0 items-center gap-1 text-[13px] font-bold text-primary hover:underline"
        >
          <ArrowLeft className="size-4 shrink-0" />
          <span className="truncate">Órdenes{neighbors.label !== "Órdenes" ? ` · ${neighbors.label}` : ""}</span>
        </Link>
        {neighbors.position && (
          <nav aria-label="Pedido anterior y siguiente" className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={!neighbors.prev}
              aria-label={neighbors.prev ? `Pedido anterior: ${neighbors.prev.folio}` : "No hay pedido anterior"}
              onClick={() => goTo(neighbors.prev)}
              className={navBtn}
            >
              <ChevronLeft className="size-4" />
              <span className="hidden md:inline">{neighbors.prev ? neighbors.prev.folio : "Primero"}</span>
            </button>
            <span className="min-w-12 text-center text-xs font-semibold whitespace-nowrap text-muted-foreground">
              {neighbors.position.index} de {neighbors.position.total}
            </span>
            <button
              type="button"
              disabled={!neighbors.next}
              aria-label={neighbors.next ? `Pedido siguiente: ${neighbors.next.folio}` : "No hay pedido siguiente"}
              onClick={() => goTo(neighbors.next)}
              className={navBtn}
            >
              <span className="hidden md:inline">{neighbors.next ? neighbors.next.folio : "Último"}</span>
              <ChevronRight className="size-4" />
            </button>
          </nav>
        )}
      </div>

      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h1 className="text-2xl font-black tracking-[-0.02em] md:text-3xl">{order.orderNumber}</h1>
            <StatusChip tone={automated ? "blue" : "neutral"}>{shipName}</StatusChip>
            {unpaid ? (
              <StatusChip tone="red">Pendiente de pago</StatusChip>
            ) : (
              <OrderStatusChip status={order.status} />
            )}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
            {due && (
              <span className={cn("font-bold", dueClass)}>
                {due.label} · {due.dateLabel}
              </span>
            )}
            <span>Creada el {formatWhen(order.createdAt)}</span>
            {order.orderNumber.startsWith("TMP-") && (
              <span title="El folio oficial (CM-XXXXXX) se asigna cuando se confirma el pago — este es solo el folio temporal.">
                · Folio pendiente de pago
              </span>
            )}
          </p>
        </div>
        <Link
          href={`/ordenes/${order.id}/imprimir`}
          target="_blank"
          rel="noopener"
          aria-label="Imprimir resumen"
          className={cn(buttonVariants({ variant: "outline" }), "h-9 shrink-0 gap-1.5 px-2.5 md:h-8")}
        >
          <Printer className="size-4" />
          <span className="hidden md:inline">Imprimir resumen</span>
        </Link>
      </header>

      {!canOperate && (
        <div className="rounded-2xl border border-chip-blue-fg/20 bg-chip-blue px-4 py-3 text-sm text-chip-blue-fg">
          <p className="font-extrabold">Vista de Atención al cliente</p>
          <p className="mt-0.5">
            Consulta, reenvía el correo, deja notas y descarga la guía. No cambia estados, no cancela, no genera
            guías ni ve devoluciones.
          </p>
        </div>
      )}

      {systemNotes.map((n) => (
        <div
          key={n.text}
          className="rounded-2xl border border-chip-amber-fg/20 bg-chip-amber px-4 py-3 text-sm text-chip-amber-fg"
        >
          <p className="font-extrabold">Aviso del sistema</p>
          <p className="mt-0.5 break-words">{n.text}</p>
        </div>
      ))}

      <div className="grid grid-cols-1 gap-3.5 md:gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3.5 md:gap-4">
          {order.paymentMode === "TRANSFER" && (
            <TransferOrderCard order={order} canOperate={canOperate} onOrderChange={setOrder} />
          )}
          {order.paymentMode === "TRANSFER" && (
            <ShipmentGroupCard order={order} canOperate={canOperate} onOrderChange={setOrder} />
          )}
          {stepIndex >= 0 && !transferOpen && (
            <Card className="px-4 py-3 md:px-5">
              <OrderProgress stepIndex={stepIndex} express={automated} />
            </Card>
          )}

          {/* Siguiente paso */}
          {!transferOpen && (
          <section
            aria-label="Siguiente paso"
            className={cn(
              "flex flex-col gap-2.5 rounded-2xl border px-4 py-4 md:px-5",
              nextKind === "dark" && "border-primary bg-primary text-primary-foreground",
              nextKind === "alert" && "border-chip-red-fg/20 bg-chip-red text-chip-red-fg",
              nextKind === "light" && "border-border bg-card"
            )}
          >
            <p className="text-[11px] font-extrabold tracking-wide uppercase opacity-80">{nextKicker}</p>
            <h2 className="text-lg leading-snug font-black tracking-tight md:text-xl">{nextTitle}</h2>
            {nextBody && <p className="max-w-prose text-[13px] leading-relaxed opacity-90 md:text-sm">{nextBody}</p>}

            {showQuoteTools && (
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
                    <SelectTrigger className="h-10 w-full bg-white text-foreground sm:w-96 md:h-9">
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
                    className="h-9 md:h-8 gap-1.5 border-white/40 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit"
                    disabled={quotesLoading || !packages}
                    onClick={fetchQuotes}
                  >
                    <RefreshCw className={cn("size-4", quotesLoading && "animate-spin")} />
                    {quotesLoading ? "Cotizando..." : quotes ? "Volver a cotizar" : "Cotizar paqueterías"}
                  </Button>
                </div>

                {quotes && quotes.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs opacity-80">
                      Cotizado con {quotes.length} paquetería{quotes.length === 1 ? "" : "s"}, de más barata a más
                      cara — la clienta ya pagó el envío al comprar, esto es solo lo que cobraría Enviatodo.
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
                            "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-left text-sm transition-colors",
                            isSelected
                              ? "border-2 border-white bg-white text-primary"
                              : "border-white/40 bg-transparent hover:bg-white/10"
                          )}
                        >
                          <div>
                            <p className="font-bold">
                              {quote.carrier} — {quote.serviceName}
                            </p>
                            <p className="text-xs opacity-80">
                              {quote.viaTransport}
                              {quote.estimatedDate &&
                                ` · Estimado: ${new Date(quote.estimatedDate).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}`}
                            </p>
                          </div>
                          <span className="shrink-0 font-extrabold">{formatCurrency(quote.amount)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {quotes === null && (
                  <p className="text-sm opacity-80">
                    Cotiza primero para poder elegir la paquetería — la guía no se genera sin comparar opciones
                    antes.
                  </p>
                )}

                {quotes && quotes.length === 0 && (
                  <p className="text-sm opacity-80">
                    Ninguna paquetería respondió con cotización en este momento — puedes generar la guía con la
                    paquetería predeterminada o volver a cotizar.
                  </p>
                )}

                {quotes !== null && (
                  <Button
                    type="button"
                    disabled={
                      shipmentBusy || !packages || groupBlocksGuide || (quotes.length > 0 && !selectedQuote)
                    }
                    className={cn(primaryBtn, "w-fit")}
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
            )}

            {/* Express con guía: descargar */}
            {automated && order.status === "PROCESSING" && canDownloadGuide && (
              <Button
                type="button"
                className={cn(primaryBtn, "w-fit")}
                disabled={labelBusy}
                onClick={downloadLabel}
              >
                <Download className="size-4" />
                {labelBusy ? "Descargando..." : "Descargar guía (PDF)"}
              </Button>
            )}

            {/* Estándar: marcar En proceso */}
            {showManualAdvance && order.status === "PAID" && (
              <Button type="button" className={cn(primaryBtn, "w-fit")} disabled={busy} onClick={advanceStatus}>
                Marcar como {ORDER_STATUS_LABEL[next!]}
              </Button>
            )}

            {/* Estándar: capturar número y marcar Enviada */}
            {showManualAdvance && next === "SHIPPED" && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-3">
                  <Input
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Número de rastreo (opcional)"
                    aria-label="Número de rastreo"
                    className={cn(nextInput, "h-10 md:h-9")}
                  />
                  <Input
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                    placeholder="Paquetería (ej. Correos de México)"
                    aria-label="Paquetería"
                    className={cn(nextInput, "h-10 md:h-9")}
                  />
                </div>
                <Button type="button" className={cn(primaryBtn, "w-fit")} disabled={busy} onClick={advanceStatus}>
                  Marcar como {ORDER_STATUS_LABEL.SHIPPED}
                </Button>
              </div>
            )}

            {/* Estándar enviada: entregada es opcional */}
            {showManualAdvance && next === "DELIVERED" && !pendingReturn && (
              <Button
                type="button"
                variant="outline"
                className="h-9 md:h-8 w-fit"
                disabled={busy}
                onClick={advanceStatus}
              >
                Marcar como Entregada (opcional)
              </Button>
            )}

            {/* Express: respaldo manual si algo falla con Enviatodo/Estafeta */}
            {manualFallback && next && (
              <details className="group text-[13px]">
                <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-1 font-semibold opacity-80 hover:opacity-100 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
                  Solo si algo falla con Enviatodo o Estafeta
                </summary>
                <div className="mt-2 flex flex-col gap-3 border-t border-current/20 pt-3">
                  <p className="opacity-80">Pide confirmación antes de cambiar el estado a mano.</p>
                  {next === "SHIPPED" && (
                    <div className="flex flex-wrap gap-3">
                      <Input
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="Número de rastreo (opcional)"
                        aria-label="Número de rastreo"
                        className={cn(nextInput, "h-10 md:h-9")}
                      />
                      <Input
                        value={carrier}
                        onChange={(e) => setCarrier(e.target.value)}
                        placeholder="Paquetería (opcional)"
                        aria-label="Paquetería"
                        className={cn(nextInput, "h-10 md:h-9")}
                      />
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      "h-9 md:h-8 w-fit",
                      onDark && "border-white/40 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit"
                    )}
                    disabled={busy}
                    onClick={advanceStatus}
                  >
                    Marcar como {ORDER_STATUS_LABEL[next]} (manual)
                  </Button>
                </div>
              </details>
            )}
          </section>
          )}

          {/* Artículos */}
          <SectionCard
            title="Artículos"
            subtitle={order.couponCode ? `Cupón aplicado: ${order.couponCode}` : "Sin cupón aplicado."}
          >
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border md:hidden">
              {order.items.map((item) => (
                <li key={item.id} className="flex gap-3 p-3">
                  <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {item.productImage && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.productImage} alt={item.productName} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="leading-snug font-bold">
                      {item.productName}
                      {item.madeToOrder && (
                        <StatusChip tone="plum" className="ml-2 px-2 py-0 align-middle text-[11px]">
                          Sobre pedido
                        </StatusChip>
                      )}
                    </p>
                    <div className="mt-0.5 text-xs text-muted-foreground">{renderItemVariant(item)}</div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="text-muted-foreground">
                        {item.quantity} × {formatCurrency(item.unitFinalPrice)}
                      </span>
                      <span className="font-bold">{formatCurrency(item.lineTotal)}</span>
                    </div>
                    {renderChangeSize(item)}
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-14"></TableHead>
                    <TableHead>Producto</TableHead>
                    <TableHead>Talla</TableHead>
                    <TableHead>Cant.</TableHead>
                    <TableHead>Precio</TableHead>
                    <TableHead className="text-right">Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="relative size-11 overflow-hidden rounded-lg bg-muted">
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
                      <TableCell className="font-bold">
                        {item.productName}
                        {item.madeToOrder && (
                          <StatusChip tone="plum" className="ml-2 px-2 py-0 align-middle text-[11px]">
                            Sobre pedido
                          </StatusChip>
                        )}
                        {item.productSku && (
                          <div className="text-xs font-normal text-muted-foreground">SKU {item.productSku}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {renderItemVariant(item)}
                        {renderChangeSize(item)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{item.quantity}</TableCell>
                      <TableCell>{formatCurrency(item.unitFinalPrice)}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(item.lineTotal)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </SectionCard>

          {/* Solicitud de devolución */}
          {order.returnRequest && canOperate && (
            <SectionCard
              title="Solicitud de devolución"
              subtitle={`La clienta la mandó el ${formatWhen(order.returnRequest.createdAt)}`}
              action={
                <StatusChip
                  tone={
                    order.returnRequest.status === "PENDING"
                      ? "red"
                      : order.returnRequest.status === "APPROVED"
                        ? "green"
                        : order.returnRequest.status === "RESOLVED"
                          ? "blue"
                          : "neutral"
                  }
                >
                  {order.returnRequest.status === "PENDING"
                    ? "Por responder"
                    : order.returnRequest.status === "APPROVED"
                      ? "Aprobada y reembolsada"
                      : RETURN_REQUEST_STATUS_LABEL[order.returnRequest.status]}
                </StatusChip>
              }
            >
              <p className="rounded-xl bg-muted/50 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                {order.returnRequest.reason}
              </p>

              {order.returnRequest.status === "PENDING" ? (
                <div className="flex flex-wrap gap-3">
                  <Button type="button" className="h-9 md:h-8 gap-1.5" onClick={() => setApproveReturnDialogOpen(true)} disabled={busy}>
                    <Undo2 className="size-4" />
                    Aprobar y reembolsar
                  </Button>
                  <Button type="button" variant="outline" className="h-9 md:h-8" onClick={handleRejectReturn} disabled={busy}>
                    Rechazar (la clienta recibe el motivo)
                  </Button>
                  <Button type="button" variant="outline" className="h-9 md:h-8" onClick={handleCloseReturn} disabled={busy}>
                    Concluir (ya se resolvió)
                  </Button>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground">
                  {order.returnRequest.status === "RESOLVED" && (
                    <p>Se resolvió con la clienta por otro medio, sin reembolso.</p>
                  )}
                  {order.returnRequest.resolutionNote && (
                    <p>
                      {order.returnRequest.status === "RESOLVED" ? "Mensaje que recibió" : "Respuesta"}:{" "}
                      {order.returnRequest.resolutionNote}
                    </p>
                  )}
                  {order.returnRequest.refundMode && (
                    <p>
                      Reembolso: {REFUND_MODE_LABEL[order.returnRequest.refundMode]}
                      {order.returnRequest.refundedAmount
                        ? ` · ${formatCurrency(order.returnRequest.refundedAmount)}`
                        : ""}
                    </p>
                  )}
                  {order.returnRequest.resolvedAt && <p>Resuelta el {formatWhen(order.returnRequest.resolvedAt)}</p>}
                </div>
              )}
            </SectionCard>
          )}

          {/* Guía de envío (no aplica a un apartado que aún no elige su envío) */}
          {!noShippingYet && (
          <SectionCard
            title="Guía de envío"
            subtitle={
              order.shipment
                ? "Generada automáticamente vía Enviatodo/Estafeta."
                : automated
                  ? "El estatus de la paquetería se actualiza cada ~30 min."
                  : "Envío Estándar: el número se captura a mano."
            }
          >
            {order.shipment ? (
              <>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="inline text-muted-foreground">Paquetería: </dt>
                    <dd className="inline font-bold">{order.shipment.carrier}</dd>
                  </div>
                  {order.shipment.trackingId && (
                    <div>
                      <dt className="inline text-muted-foreground">Número: </dt>
                      <dd className="inline font-bold">{order.shipment.trackingId}</dd>
                    </div>
                  )}
                  {adminShipment?.providerServiceName && (
                    <div>
                      <dt className="inline text-muted-foreground">Servicio: </dt>
                      <dd className="inline font-bold">{adminShipment.providerServiceName}</dd>
                    </div>
                  )}
                  {adminShipment?.quotedAmount !== undefined && (
                    <div>
                      <dt className="inline text-muted-foreground">Costo real: </dt>
                      <dd className="inline font-bold">{formatCurrency(adminShipment.quotedAmount)}</dd>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <dt className="inline text-muted-foreground">Estatus de la paquetería: </dt>
                    <dd className="inline">
                      {order.shipment.carrierStatus ? (
                        <StatusChip tone="blue" className="px-2.5 py-0.5 text-xs">
                          {order.shipment.carrierStatus}
                        </StatusChip>
                      ) : (
                        "Sin actualizaciones todavía"
                      )}
                      {order.shipment.carrierStatusAt && (
                        <span className="text-muted-foreground"> — {formatWhen(order.shipment.carrierStatusAt)}</span>
                      )}
                    </dd>
                  </div>
                </dl>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 md:h-8 w-fit gap-1.5"
                  disabled={labelBusy}
                  onClick={downloadLabel}
                >
                  <Download className="size-4" />
                  {labelBusy ? "Descargando..." : "Descargar guía (PDF)"}
                </Button>
              </>
            ) : !automated && (order.status === "SHIPPED" || order.status === "DELIVERED") ? (
              <>
                {order.trackingNumber ? (
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="inline text-muted-foreground">Paquetería: </dt>
                      <dd className="inline font-bold">{order.carrier ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="inline text-muted-foreground">Número: </dt>
                      <dd className="inline font-bold">{order.trackingNumber}</dd>
                    </div>
                    <div className="sm:col-span-2 text-muted-foreground">No se consulta: es manual.</div>
                  </dl>
                ) : (
                  <p className="text-sm text-muted-foreground">Este pedido se envió sin número de rastreo.</p>
                )}
                {canEditTracking && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 md:h-8 w-fit gap-1.5"
                    onClick={() => setTrackingDialogOpen(true)}
                  >
                    <Pencil className="size-4" />
                    {order.trackingNumber ? "Corregir guía" : "Agregar guía"}
                  </Button>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {unpaid
                  ? "La guía queda disponible al pagar."
                  : off
                    ? "No se generó guía para esta orden."
                    : !automated
                      ? "Envío Estándar: no hay guía automática. El número se captura al marcarla como Enviada."
                      : !canOperate
                        ? "Todavía no hay guía. La genera el equipo de operación."
                        : "Todavía no hay guía. Se cotiza y se genera en la tarjeta de “Siguiente paso”."}
              </p>
            )}
          </SectionCard>
          )}

          {/* Notas internas */}
          <SectionCard
            title="Notas internas"
            subtitle="Solo las ve el equipo, nunca la compradora. Por ejemplo, una petición que dio por teléfono."
            action={
              notesDirty ? (
                <span className="text-xs font-bold text-chip-amber-fg">Sin guardar</span>
              ) : order.adminNotesUpdatedAt ? (
                <span className="text-xs text-muted-foreground">
                  Última edición: {formatWhen(order.adminNotesUpdatedAt)}
                </span>
              ) : undefined
            }
          >
            <Textarea
              value={adminNotesDraft}
              onChange={(e) => setAdminNotesDraft(e.target.value)}
              placeholder="Sin notas todavía..."
              aria-label="Nota interna"
              rows={3}
            />
            {notesDirty && (
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 md:h-8"
                disabled={savingNotes}
                onClick={() => setAdminNotesDraft(order.adminNotes ?? "")}
              >
                Descartar
              </Button>
              <Button
                type="button"
                className="h-9 md:h-8"
                disabled={savingNotes}
                onClick={() => void handleSaveAdminNotes()}
              >
                {savingNotes ? "Guardando..." : "Guardar nota"}
              </Button>
            </div>
            )}
          </SectionCard>

          {/* Todo lo que ha pasado */}
          <SectionCard
            title="Todo lo que ha pasado"
            subtitle="Reúne el pago, la guía, la devolución, los cambios de talla, de correo y de guía, y los correos reenviados."
          >
            <OrderTimeline events={timeline} />
          </SectionCard>
        </div>

        <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-6">
          {/* Clienta y envío: una sola tarjeta, para copiar los datos de contacto y la dirección de un vistazo (guías de Correos). */}
          <SectionCard title="Clienta y envío">
            <div className="flex flex-col gap-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-extrabold">{order.shippingAddress?.fullName ?? order.customerName ?? "—"}</p>
                <StatusChip tone="neutral" className="px-2.5 py-0 text-[11px]">
                  {isGuest ? "Invitada" : "Registrada"}
                </StatusChip>
              </div>
              <p className="break-all text-muted-foreground">
                {order.email ?? (order.customerPhone ? "Sin correo (se le avisa por WhatsApp)" : "Sin correo")}
              </p>
              {order.customerPhone && (
                <p className="text-muted-foreground">
                  {formatPhone(order.customerPhone)}
                  <span className="text-xs"> · {channelLabel(order.channel)}</span>
                </p>
              )}
              {(order.shippingAddress?.phone || !order.customerPhone) &&
                !samePhone(order.shippingAddress?.phone, order.customerPhone) && (
                  <p className="text-muted-foreground">{order.shippingAddress?.phone ?? "—"}</p>
                )}
              <RepeatCustomerNote order={order} />
              {buyerNotes.length > 0 && (
                <p className="mt-2 rounded-xl bg-muted/50 px-3 py-2 text-muted-foreground">
                  <span className="font-bold text-foreground">Nota de la clienta: </span>
                  {buyerNotes.map((n) => n.text).join(" ")}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-3">
              <p className="text-[11px] font-extrabold tracking-wide text-muted-foreground uppercase">Envío a</p>
              {order.shippingAddress ? (
                <>
                  <div className="flex flex-col gap-0.5 text-sm">
                    <p>
                      {order.shippingAddress.street} {order.shippingAddress.extNumber}
                      {order.shippingAddress.intNumber ? `, Int. ${order.shippingAddress.intNumber}` : ""},{" "}
                      {order.shippingAddress.suburb}
                    </p>
                    <p className="text-muted-foreground">
                      {order.shippingAddress.city}, {order.shippingAddress.state ?? order.shippingAddress.stateCode} · CP{" "}
                      {order.shippingAddress.postalCode}
                      {order.shippingAddress.country ? ` · ${order.shippingAddress.country}` : ""}
                    </p>
                    {order.shippingAddress.reference && (
                      <p className="text-muted-foreground">Referencia: {order.shippingAddress.reference}</p>
                    )}
                  </div>
                  <Button type="button" variant="outline" className="h-9 md:h-8 w-fit gap-1.5" onClick={copyAddress}>
                    <Copy className="size-4" />
                    Copiar dirección
                  </Button>
                  <div className="text-sm">
                    <p className="font-bold">Método {order.shippingMethod}</p>
                    {order.shippingMethodDescription && (
                      <p className="text-muted-foreground">{order.shippingMethodDescription}</p>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Todavía no da su dirección: la captura al liquidar su saldo.
                </p>
              )}
            </div>

            {(canEditEmail || canResendEmail || unpaid) && (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                {canResendEmail && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 md:h-8 justify-start gap-1.5"
                    disabled={resending}
                    onClick={handleResendEmail}
                  >
                    {resending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    Reenviar correo
                    <span className="ml-auto text-xs font-normal text-muted-foreground">«{resendEmailLabel}»</span>
                  </Button>
                )}
                {canEditEmail && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 md:h-8 justify-start gap-1.5"
                    onClick={() => setEmailDialogOpen(true)}
                  >
                    <Mail className="size-4" />
                    Corregir correo
                  </Button>
                )}
                {unpaid && (
                  <p className="text-xs text-muted-foreground">Mientras no pague no hay correo que reenviar.</p>
                )}
              </div>
            )}
          </SectionCard>

          {/* Pago */}
          <SectionCard title="Pago">
            {transferOpen ? (
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip tone="amber">{ORDER_STATUS_LABEL[order.status]}</StatusChip>
                <span className="text-xs text-muted-foreground">El detalle de pagos está en la tarjeta del apartado.</span>
              </div>
            ) : paid ? (
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip tone="green">Pago confirmado</StatusChip>
                {order.paidAt && <span className="text-xs text-muted-foreground">{formatWhen(order.paidAt)}</span>}
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <div>
                  <StatusChip tone="red">Sin pagar</StatusChip>
                </div>
                {notesInfo.lastPaymentFailed && (
                  <p className="text-xs text-muted-foreground">El último intento de pago fue rechazado.</p>
                )}
              </div>
            )}
            <dl className="flex flex-col gap-1.5 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <dt>Subtotal</dt>
                <dd>{formatCurrency(order.subtotal)}</dd>
              </div>
              {order.discountTotal > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <dt>Descuento{order.couponCode ? ` · cupón ${order.couponCode}` : ""}</dt>
                  <dd>-{formatCurrency(order.discountTotal)}</dd>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground">
                <dt>{noShippingYet ? "Envío" : `Envío ${shippingKindLabel(order)}`}</dt>
                <dd>{noShippingYet ? "Se elige al liquidar" : formatCurrency(order.shippingTotal)}</dd>
              </div>
              {transferOpen && order.balanceDue != null && approvedPaid > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <dt>Anticipo aprobado</dt>
                  <dd>-{formatCurrency(approvedPaid)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-black">
                <dt>{paid ? "Total pagado" : transferOpen && order.balanceDue != null ? "Saldo pendiente" : "Total por pagar"}</dt>
                <dd>{formatCurrency(transferOpen && order.balanceDue != null ? order.balanceDue : order.total)}</dd>
              </div>
              {order.refundedAmount > 0 && (
                <div className="flex justify-between text-chip-red-fg">
                  <dt>Reembolsado</dt>
                  <dd>
                    {formatCurrency(order.refundedAmount)} de {formatCurrency(order.total)}
                  </dd>
                </div>
              )}
            </dl>
            {cancellable && (
              <Button
                type="button"
                variant="outline"
                className="h-9 md:h-8 border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive"
                disabled={busy}
                onClick={() => setCancelDialogOpen(true)}
              >
                {cancelLabel}
              </Button>
            )}
          </SectionCard>

          <StatusGuideCard />
        </aside>
      </div>

      {/* Hay una nota sin guardar y se quiere pasar a otra orden */}
      <Dialog open={pendingNav !== null} onOpenChange={(open) => !open && setPendingNav(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tienes una nota sin guardar en este pedido</DialogTitle>
            <DialogDescription>
              Si pasas a otro pedido sin guardarla, se pierde.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-9 md:h-8" onClick={() => setPendingNav(null)}>
              Quedarme
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-9 md:h-8"
              onClick={() => {
                const target = pendingNav;
                setPendingNav(null);
                if (target) router.push(`/ordenes/${target}`);
              }}
            >
              Pasar sin guardar
            </Button>
            <Button type="button" className="h-9 md:h-8" disabled={savingNotes} onClick={saveAndGo}>
              {savingNotes ? "Guardando..." : "Guardar y pasar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

/** ¿Son el mismo teléfono? Compara solo los dígitos (un «+52 55…» y un «5512345678» cuentan igual: se comparan los últimos 10). */
function samePhone(a?: string | null, b?: string | null): boolean {
  const da = (a ?? "").replace(/\D/g, "").slice(-10);
  const db = (b ?? "").replace(/\D/g, "").slice(-10);
  return da !== "" && da === db;
}

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  // `key` reinicia todo el estado (notas, cotizaciones, diálogos) al pasar de una orden a otra con las flechas.
  return <OrderDetail key={params.id} orderId={params.id} />;
}
