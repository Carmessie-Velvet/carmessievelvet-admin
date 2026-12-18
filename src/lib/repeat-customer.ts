import type { ApiOrder, OrderStatus } from "@/types/orders";

/**
 * Clientas que ya habían pedido: el equipo las identificaba a mano con una nota en su
 * Excel («pidió también en tal pedido»). Aquí se deduce solo.
 *
 * Una orden es de la misma clienta que otra si comparten **teléfono** (los últimos 10
 * dígitos, así no importa la lada ni cómo se tecleó) o **correo**. Solo cuentan los
 * pedidos anteriores que sí fueron un pedido: un cobro con tarjeta abandonado
 * (`PENDING`), un apartado cancelado o uno que nadie confirmó no hacen «recurrente»
 * a nadie.
 */
const NOT_A_REAL_ORDER: OrderStatus[] = ["PENDING", "PENDING_APPROVAL", "CANCELLED"];

/** Las llaves con las que se reconoce a una clienta en una orden: `tel:5512345678`, `mail:ana@correo.com`. */
export function customerKeys(order: Pick<ApiOrder, "customerPhone" | "shippingAddress" | "email">): string[] {
  const keys: string[] = [];
  const digits = (order.customerPhone ?? order.shippingAddress?.phone ?? "").replace(/\D/g, "");
  if (digits.length >= 10) keys.push(`tel:${digits.slice(-10)}`);
  const email = order.email?.trim().toLowerCase();
  if (email) keys.push(`mail:${email}`);
  return keys;
}

function isEarlier(candidate: ApiOrder, order: ApiOrder): boolean {
  return new Date(candidate.createdAt).getTime() < new Date(order.createdAt).getTime();
}

/** Los pedidos anteriores de la misma clienta entre `candidates`, del más reciente al más viejo. */
export function previousOrdersOf(order: ApiOrder, candidates: ApiOrder[]): ApiOrder[] {
  const keys = new Set(customerKeys(order));
  if (keys.size === 0) return [];
  return candidates
    .filter(
      (c) =>
        c.id !== order.id &&
        !NOT_A_REAL_ORDER.includes(c.status) &&
        isEarlier(c, order) &&
        customerKeys(c).some((k) => keys.has(k))
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Para la lista de órdenes: `id de la orden → sus pedidos anteriores`, solo de las que
 * tienen alguno. Una pasada por llave en vez de comparar cada orden contra todas.
 */
export function buildRepeatIndex(orders: ApiOrder[]): Map<string, ApiOrder[]> {
  const byKey = new Map<string, ApiOrder[]>();
  for (const order of orders) {
    if (NOT_A_REAL_ORDER.includes(order.status)) continue;
    for (const key of customerKeys(order)) {
      const group = byKey.get(key);
      if (group) group.push(order);
      else byKey.set(key, [order]);
    }
  }
  const index = new Map<string, ApiOrder[]>();
  for (const order of orders) {
    const seen = new Set<string>();
    const previous: ApiOrder[] = [];
    for (const key of customerKeys(order)) {
      for (const other of byKey.get(key) ?? []) {
        if (other.id !== order.id && !seen.has(other.id) && isEarlier(other, order)) {
          seen.add(other.id);
          previous.push(other);
        }
      }
    }
    if (previous.length > 0) {
      previous.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      index.set(order.id, previous);
    }
  }
  return index;
}

/** «CM-001003 y CM-000998» — los folios de los pedidos anteriores, para el tooltip de la lista. */
export function previousOrdersLabel(previous: ApiOrder[], max = 3): string {
  const numbers = previous.slice(0, max).map((o) => o.orderNumber);
  const more = previous.length - numbers.length;
  return numbers.join(", ") + (more > 0 ? ` y ${more} más` : "");
}
