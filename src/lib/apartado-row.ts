import { formatCurrency } from "@/lib/format-currency";
import { dueInfo, type DueTone } from "@/lib/lead-time";
import { TRANSFER_OPEN_STATUSES } from "@/lib/order-view";
import type { ApiOrder } from "@/types/orders";

/** Una línea corta bajo el estado de un apartado en la lista de órdenes. */
export interface ApartadoNote {
  text: string;
  /** Mismo vocabulario que la fecha prometida: rojo si vencida, ámbar si urge, neutro si hay tiempo. */
  tone: DueTone;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function daysUntil(date: Date, now: Date): number {
  const a = new Date(date);
  a.setHours(0, 0, 0, 0);
  const b = new Date(now);
  b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / DAY_MS);
}

/**
 * Lo que el chip de estado no dice de un apartado y se necesita para ubicarlo en la
 * lista sin abrirlo: cuánto falta para entregarlo (en elaboración), cuánto le queda a
 * la clienta para liquidar, o que hay un comprobante esperando. `null` para una orden
 * de Stripe o un apartado que ya se liquidó (ahí manda el estado normal de envío).
 */
export function apartadoNote(order: ApiOrder, now: Date): ApartadoNote | null {
  if (order.paymentMode !== "TRANSFER" || !TRANSFER_OPEN_STATUSES.includes(order.status)) return null;

  switch (order.status) {
    case "PENDING_APPROVAL":
      return { text: "Falta confirmarlo", tone: "soon" };
    case "DEPOSIT_UNDER_REVIEW":
    case "BALANCE_UNDER_REVIEW":
      return { text: "Revisa el comprobante", tone: "soon" };
    case "AWAITING_DEPOSIT":
      return order.depositAmount ? { text: `Anticipo ${formatCurrency(order.depositAmount)}`, tone: "ok" } : null;
    case "RESERVED": {
      const due = dueInfo(order, now);
      return due ? { text: due.label, tone: due.tone } : null;
    }
    case "READY": {
      if (!order.balanceDueAt) return null;
      const date = new Date(order.balanceDueAt);
      const days = daysUntil(date, now);
      if (days < 0) return { text: `Plazo vencido hace ${-days} ${-days === 1 ? "día" : "días"}`, tone: "late" };
      if (days === 0) return { text: "Liquida hoy", tone: "soon" };
      if (days <= 3) return { text: `Liquida en ${days} ${days === 1 ? "día" : "días"}`, tone: "soon" };
      return {
        text: `Liquida antes del ${date.toLocaleDateString("es-MX", { day: "numeric", month: "short" })}`,
        tone: "ok",
      };
    }
    default:
      return null;
  }
}
