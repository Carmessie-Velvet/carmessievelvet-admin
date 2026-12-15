import type { ChipTone } from "@/components/ui/status-chip";
import { dueInfo } from "@/lib/lead-time";
import { isAutomatedShipping, type ApiOrder, type OrderChannel, type OrderItem, type OrderStatus } from "@/types/orders";

/** Color de la etiqueta de cada estatus (mismos tonos del diseño nuevo). */
export const STATUS_TONE: Record<OrderStatus, ChipTone> = {
  PENDING: "neutral",
  PAID: "amber",
  PROCESSING: "plum",
  SHIPPED: "blue",
  DELIVERED: "green",
  CANCELLED: "neutral",
  REFUNDED: "red",
  PARTIALLY_REFUNDED: "red",
  // Pedidos por transferencia (apartado).
  PENDING_APPROVAL: "red",
  AWAITING_DEPOSIT: "amber",
  DEPOSIT_UNDER_REVIEW: "plum",
  RESERVED: "blue",
  READY: "green",
  BALANCE_UNDER_REVIEW: "plum",
};

/** Color del texto de «Atrasada 2 días» / «Quedan 12 días» según qué tan cerca está la fecha. */
export const DUE_TEXT_CLASS = { late: "text-chip-red-fg", soon: "text-chip-amber-fg", ok: "text-chip-neutral-fg" } as const;

/** De dónde llegó el pedido, en palabras del equipo ("ADMIN" = lo dio de alta una persona del equipo). */
export function channelLabel(channel: OrderChannel | undefined): string {
  switch (channel) {
    case "WHATSAPP":
      return "WhatsApp";
    case "INSTAGRAM":
      return "Instagram";
    case "ADMIN":
      return "Alta del equipo";
    default:
      return "Tienda en línea";
  }
}

/** Estatus de un apartado por transferencia que aún no se liquida (falta anticipo o saldo). */
export const TRANSFER_OPEN_STATUSES: OrderStatus[] = [
  "PENDING_APPROVAL",
  "AWAITING_DEPOSIT",
  "DEPOSIT_UNDER_REVIEW",
  "RESERVED",
  "READY",
  "BALANCE_UNDER_REVIEW",
];

/**
 * Estatus con el dinero ya cobrado de verdad (una cancelada sin pagar no cuenta).
 * Un apartado abierto tampoco: a lo sumo lleva el anticipo, no el pedido pagado.
 */
export function wasPaid(order: Pick<ApiOrder, "status" | "paidAt">): boolean {
  if (order.status === "PENDING") return false;
  if (TRANSFER_OPEN_STATUSES.includes(order.status)) return false;
  if (order.status === "CANCELLED") return Boolean(order.paidAt);
  return true;
}

/** "M", "Top M · Pantalón S" — la talla (y el color) de una línea, sea prenda sola o set. */
export function itemVariantLabel(item: OrderItem): string {
  if (item.selections && item.selections.length > 0) {
    return [...item.selections]
      .sort((a, b) => a.position - b.position)
      .map((s) => `${s.componentName} ${s.size}${s.color ? ` (${s.color})` : ""}`)
      .join(" · ");
  }
  return `${item.size ?? "—"}${item.color ? ` · ${item.color}` : ""}`;
}

/** Todas las tallas distintas de una orden (para el filtro por talla). */
export function orderSizes(order: Pick<ApiOrder, "items">): string[] {
  const sizes = new Set<string>();
  for (const item of order.items) {
    if (item.selections && item.selections.length > 0) {
      item.selections.forEach((s) => sizes.add(s.size));
    } else if (item.size) {
      sizes.add(item.size);
    }
  }
  return [...sizes];
}

export function isExpress(order: Pick<ApiOrder, "shippingMethod">): boolean {
  return isAutomatedShipping(order.shippingMethod);
}

/**
 * Un apartado por transferencia todavía no tiene método de envío: la clienta lo
 * elige hasta que liquida su saldo. Antes de eso no hay «Estándar» ni guía de
 * qué hablar — la API ni siquiera manda `shippingMethod`.
 */
export function shippingPending(order: Pick<ApiOrder, "shippingMethod" | "paymentMode" | "status">): boolean {
  return order.paymentMode === "TRANSFER" && !order.shippingMethod && TRANSFER_OPEN_STATUSES.includes(order.status);
}

/** "Express" / "Estándar" — cómo se le dice al método de envío en el panel. */
export function shippingKindLabel(order: Pick<ApiOrder, "shippingMethod" | "paymentMode" | "status">): string {
  if (shippingPending(order)) return "Envío por elegir";
  return isExpress(order) ? "Express" : "Estándar";
}

/** Estado de la guía en una línea corta, para la lista. Vacío si ya no aplica. */
export function guideSummary(order: ApiOrder): string {
  if (order.status === "PENDING" || order.status === "CANCELLED") return "";
  if (order.status === "REFUNDED" || order.status === "PARTIALLY_REFUNDED") return "";
  if (isExpress(order)) return order.shipment ? "Guía Estafeta" : "Sin guía todavía";
  return order.trackingNumber ?? "Sin número";
}

export type NextActionKey =
  | "generate-guide"
  | "mark-processing"
  | "download-guide"
  | "capture-number"
  | "view-return";

export interface NextAction {
  key: NextActionKey | null;
  /** Lo que hay que hacer, si hay algo. */
  action: string;
  /** Lo que se dice cuando no hay nada que hacer. */
  note: string;
}

/**
 * Qué sigue para esta orden — el mismo criterio del diseño: en Express todo
 * lo mueve la guía; en Estándar el equipo marca cada paso a mano y «Enviada»
 * es el último (la entrega rara vez se confirma).
 */
export function nextActionFor(order: ApiOrder, hasPendingReturn: boolean): NextAction {
  if (hasPendingReturn) return { key: "view-return", action: "Ver devolución", note: "" };
  const express = isExpress(order);
  switch (order.status) {
    case "PAID":
      return express
        ? { key: "generate-guide", action: "Generar guía", note: "" }
        : { key: "mark-processing", action: "Marcar En proceso", note: "" };
    case "PROCESSING":
      return express
        ? { key: "download-guide", action: "Descargar guía", note: "" }
        : { key: "capture-number", action: "Capturar número", note: "" };
    case "SHIPPED":
      return { key: null, action: "", note: express ? "Se actualiza sola" : "Nada pendiente" };
    case "PENDING":
      return { key: null, action: "", note: "Esperando el pago" };
    default:
      return { key: null, action: "", note: "—" };
  }
}

/** Una línea de las notas de la orden, ya clasificada. */
export interface OrderNoteLine {
  text: string;
  kind: "buyer" | "system";
}

const PAYMENT_FAILED_RE = /^payment attempt failed/i;

/**
 * `Order.notes` mezcla lo que escribió la compradora en el checkout con
 * líneas que agrega el sistema (`Payment attempt failed: …` cuando un cobro
 * se rechaza, `OVERSELL: …`). El panel solo muestra a la clienta lo que
 * ayuda: un pago rechazado no se menciona en una orden ya pagada (decisión
 * del 2026-12-04: una orden se lee como pagada o sin pagar), y el texto crudo
 * del proveedor nunca se enseña.
 */
export function parseOrderNotes(order: Pick<ApiOrder, "notes" | "status" | "paidAt">): {
  lines: OrderNoteLine[];
  lastPaymentFailed: boolean;
} {
  const lines: OrderNoteLine[] = [];
  let lastPaymentFailed = false;
  for (const raw of (order.notes ?? "").split("\n")) {
    const text = raw.trim();
    if (!text) continue;
    if (PAYMENT_FAILED_RE.test(text)) {
      lastPaymentFailed = true;
      continue;
    }
    lines.push({ text, kind: /^oversell/i.test(text) ? "system" : "buyer" });
  }
  return { lines, lastPaymentFailed: lastPaymentFailed && !wasPaid(order) };
}

export function orderPrimaryName(order: Pick<ApiOrder, "items">): string {
  const first = order.items[0];
  if (!first) return "—";
  return order.items.length > 1 ? `${first.productName} +${order.items.length - 1}` : first.productName;
}

export function orderTotalPieces(order: Pick<ApiOrder, "items">): number {
  return order.items.reduce((sum, i) => sum + i.quantity, 0);
}

/**
 * Orden de la lista: primero lo que vence antes (las atrasadas arriba); lo que
 * ya no está en elaboración va después, de la más reciente a la más vieja.
 */
export function compareByDue(a: ApiOrder, b: ApiOrder, now: Date): number {
  const key = (o: ApiOrder) => {
    const info = dueInfo(o, now);
    return info ? info.date.getTime() : Number.MAX_SAFE_INTEGER - new Date(o.createdAt).getTime() / 1000;
  };
  return key(a) - key(b);
}

/**
 * Lo que un apartado le pide al equipo en cada etapa — es lo que cuentan los
 * avisos del panel y lo que filtra `/ordenes?vista=layaway&etapa=…`, así el
 * número de la campana y la lista que abre siempre coinciden.
 */
export type TransferStage = "confirmar" | "comprobantes" | "vencidas";

export const TRANSFER_STAGE_LABEL: Record<TransferStage, string> = {
  confirmar: "Por confirmar",
  comprobantes: "Comprobantes por validar",
  vencidas: "Liquidación vencida",
};

/** Lo registró el asistente y una persona aún no lo confirma (la clienta ni sabe de él). */
export function isTransferDraft(order: Pick<ApiOrder, "status" | "paymentMode">): boolean {
  return order.paymentMode === "TRANSFER" && order.status === "PENDING_APPROVAL";
}

/** La clienta ya subió un comprobante (del anticipo o del saldo) y falta aprobarlo o rechazarlo. */
export function hasReceiptToReview(order: Pick<ApiOrder, "status" | "paymentMode">): boolean {
  return (
    order.paymentMode === "TRANSFER" &&
    (order.status === "DEPOSIT_UNDER_REVIEW" || order.status === "BALANCE_UNDER_REVIEW")
  );
}

/** La pieza está lista y la clienta ya pasó su plazo sin recargo: se le está cobrando por día. */
export function isBalanceOverdue(
  order: Pick<ApiOrder, "status" | "paymentMode" | "balanceDueAt">,
  now: Date = new Date()
): boolean {
  return (
    order.paymentMode === "TRANSFER" &&
    order.status === "READY" &&
    !!order.balanceDueAt &&
    new Date(order.balanceDueAt).getTime() < now.getTime()
  );
}

export function matchesTransferStage(order: ApiOrder, stage: TransferStage, now: Date = new Date()): boolean {
  switch (stage) {
    case "confirmar":
      return isTransferDraft(order);
    case "comprobantes":
      return hasReceiptToReview(order);
    case "vencidas":
      return isBalanceOverdue(order, now);
  }
}

export function parseTransferStage(value: string | null): TransferStage | null {
  return value === "confirmar" || value === "comprobantes" || value === "vencidas" ? value : null;
}
