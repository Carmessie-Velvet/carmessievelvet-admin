import { formatCurrency } from "@/lib/format-currency";
import { wasPaid } from "@/lib/order-view";
import { RESEND_TEMPLATE_LABEL, type ApiOrder } from "@/types/orders";
import type { ChipTone } from "@/components/ui/status-chip";

export type TimelineTag = "Pago" | "Estado" | "Talla" | "Correo" | "Guía" | "Devolución";

export const TIMELINE_TAG_TONE: Record<TimelineTag, ChipTone> = {
  Pago: "green",
  Estado: "neutral",
  Talla: "plum",
  Correo: "blue",
  Guía: "amber",
  Devolución: "red",
};

export interface TimelineEvent {
  key: string;
  tag: TimelineTag;
  title: string;
  sub?: string;
  /** ISO — para ordenar y mostrar. */
  at: string;
}

function describeVariant(size?: string | null, color?: string | null): string {
  return `${size ?? "—"}${color ? ` (${color})` : ""}`;
}

/**
 * «Todo lo que ha pasado» con la orden, del más reciente al más viejo.
 * Junta lo que la API sí registra con fecha: la creación, el pago, la
 * cancelación/reembolso, la guía, la devolución y las bitácoras de cambios de
 * talla, correo y guía y de correos reenviados. Los cambios de estatus uno
 * por uno (Pagada → En proceso…) no se muestran: la API no los expone.
 */
export function buildOrderTimeline(order: ApiOrder): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  events.push({
    key: "created",
    tag: "Estado",
    title: "Pedido creado",
    sub: wasPaid(order) ? undefined : "En espera de pago",
    at: order.createdAt,
  });

  if (order.paidAt) {
    events.push({
      key: "paid",
      tag: "Pago",
      title: "Pago recibido",
      sub: formatCurrency(order.total),
      at: order.paidAt,
    });
  }

  if (order.shipment) {
    events.push({
      key: "shipment",
      tag: "Guía",
      title: "Guía generada",
      sub: [order.shipment.carrier, order.shipment.trackingId].filter(Boolean).join(" · "),
      at: order.shipment.createdAt,
    });
  }

  if (order.cancelledAt) {
    events.push({
      key: "cancelled",
      tag: "Estado",
      title: order.refundedAmount > 0 ? "Cancelada y reembolsada" : "Cancelada",
      sub:
        [
          order.cancellationReason,
          order.refundedAmount > 0
            ? `${formatCurrency(order.refundedAmount)} de ${formatCurrency(order.total)}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      at: order.cancelledAt,
    });
  }

  // Si hubo cancelación el reembolso ya va dentro de ese evento.
  if (order.refundedAmount > 0 && !order.cancelledAt) {
    const total = order.refundedAmount >= order.total;
    events.push({
      key: "refund",
      tag: "Pago",
      title: total ? "Reembolso total" : "Reembolso parcial",
      sub: `${formatCurrency(order.refundedAmount)} de ${formatCurrency(order.total)}`,
      at: order.returnRequest?.resolvedAt ?? order.cancelledAt ?? order.updatedAt,
    });
  }

  const rr = order.returnRequest;
  if (rr) {
    events.push({ key: "return-asked", tag: "Devolución", title: "Pidió una devolución", at: rr.createdAt });
    if (rr.resolvedAt) {
      events.push({
        key: "return-done",
        tag: "Devolución",
        title:
          rr.status === "APPROVED"
            ? "Devolución aprobada"
            : rr.status === "RESOLVED"
              ? "Devolución concluida (resuelta por otro medio)"
              : "Devolución rechazada",
        sub: rr.resolutionNote ?? undefined,
        at: rr.resolvedAt,
      });
    }
  }

  for (const c of order.variantChanges ?? []) {
    const item = order.items.find((i) => i.id === c.orderItemId)?.productName ?? "Artículo";
    events.push({
      key: `variant-${c.id}`,
      tag: "Talla",
      title: "Cambio de talla",
      sub: `${item}${c.componentName ? ` — ${c.componentName}` : ""}: ${describeVariant(c.previousSize, c.previousColor)} → ${describeVariant(c.newSize, c.newColor)} · motivo: ${c.reason}`,
      at: c.createdAt,
    });
  }

  for (const c of order.emailChanges ?? []) {
    events.push({
      key: `email-${c.id}`,
      tag: "Correo",
      title: "Correo corregido",
      sub: `${c.previousEmail} → ${c.newEmail} · motivo: ${c.reason}`,
      at: c.createdAt,
    });
  }

  for (const c of order.trackingChanges ?? []) {
    const carrierChanged = c.previousCarrier !== c.newCarrier;
    events.push({
      key: `tracking-${c.id}`,
      tag: "Guía",
      title: "Guía corregida",
      sub:
        `${c.previousTrackingNumber ?? "Sin guía"} → ${c.newTrackingNumber}` +
        (carrierChanged ? ` · paquetería: ${c.previousCarrier ?? "—"} → ${c.newCarrier ?? "—"}` : "") +
        ` · motivo: ${c.reason}`,
      at: c.createdAt,
    });
  }

  for (const r of order.emailResends ?? []) {
    events.push({
      key: `resend-${r.id}`,
      tag: "Correo",
      title: `Correo «${RESEND_TEMPLATE_LABEL[r.templateKey] ?? r.templateKey}» reenviado`,
      sub: `Enviado a ${r.sentTo}`,
      at: r.createdAt,
    });
  }

  return events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}
