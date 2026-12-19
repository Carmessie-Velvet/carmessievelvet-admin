import type { ApiOrder, OrderStatus, ShipmentGroupLink } from "@/types/orders";

/** Prendas máximas por envío conjunto (la API repite la regla). */
export const SHIPMENT_GROUP_MAX_PIECES = 5;

/** Estatus en los que un pedido ya está cobrado por completo (la API usa los mismos). */
const PAID_STATUSES: OrderStatus[] = ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"];
/** Pedidos que ya no cuentan en un envío conjunto. */
const DEAD_STATUSES: OrderStatus[] = ["CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"];
/** Estatus en los que un apartado aún puede unirse a un paquete o recibir otro (antes de la guía). */
const JOINABLE_STATUSES: OrderStatus[] = [
  "AWAITING_DEPOSIT",
  "DEPOSIT_UNDER_REVIEW",
  "RESERVED",
  "READY",
  "BALANCE_UNDER_REVIEW",
  "PAID",
  "PROCESSING",
];

export const isLiveLink = (link: ShipmentGroupLink) => !DEAD_STATUSES.includes(link.status);
export const isPaidLink = (link: ShipmentGroupLink) => PAID_STATUSES.includes(link.status);

/** Los pedidos unidos a este (si es el base) que siguen vivos. */
export function liveJoinedOrders(order: ApiOrder): ShipmentGroupLink[] {
  return (order.joinedOrders ?? []).filter(isLiveLink);
}

/** El pedido está en un envío conjunto como unido o como base con unidos vivos. */
export function isInShipmentGroup(order: ApiOrder): boolean {
  return Boolean(order.shipWith) || liveJoinedOrders(order).length > 0;
}

/** Un apartado sin guía todavía puede unirse a otro paquete (o recibir otro). */
export function canJoinShipment(order: ApiOrder): boolean {
  return (
    order.paymentMode === "TRANSFER" &&
    !order.shipment &&
    JOINABLE_STATUSES.includes(order.status) &&
    !order.shipWith &&
    liveJoinedOrders(order).length === 0
  );
}

/** Folios vivos del paquete que aún no están pagados — lo que impide generar la guía. */
export function pendingGroupOrders(order: ApiOrder): ShipmentGroupLink[] {
  return liveJoinedOrders(order).filter((link) => !isPaidLink(link));
}

/** La guía de un pedido unido sale desde el base. */
export function guideComesFromBase(order: ApiOrder): ShipmentGroupLink | null {
  return order.shipWith ?? null;
}
