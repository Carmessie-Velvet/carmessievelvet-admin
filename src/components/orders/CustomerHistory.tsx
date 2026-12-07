"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { orderService } from "@/services/order-service";
import { formatCurrency } from "@/lib/format-currency";
import { orderPrimaryName, wasPaid } from "@/lib/order-view";
import { OrderStatusChip } from "@/components/orders/OrderStatusChip";
import type { ApiOrder } from "@/types/orders";

/** Cuántas órdenes se ven antes de mandar a la lista completa. */
const VISIBLE = 5;

function orderedOn(order: ApiOrder): string {
  return new Date(order.createdAt).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Historial de compras de la clienta, dentro de su tarjeta en el detalle de una
 * orden: cuántas veces ha comprado, cuánto lleva pagado (sin contar reembolsos)
 * y cada orden con su fecha, qué pidió y en qué estatus quedó. Cada folio abre
 * esa orden. Solo cuentan las órdenes que de verdad se pagaron (un carrito
 * abandonado no es una compra) más la que se está viendo.
 *
 * Se pide por correo y, si tiene cuenta, por `userId` (`getOrdersByCustomer`):
 * una orden de invitada y otra con cuenta del mismo correo salen juntas.
 * Va con `key={order.id}` desde el detalle para que al pasar a otra orden se
 * reinicie sola.
 */
export function CustomerHistory({
  orderId,
  email,
  userId,
}: {
  orderId: string;
  email: string;
  userId?: string;
}) {
  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    orderService
      .getOrdersByCustomer(email, userId)
      .then((list) => {
        if (!cancelled) setOrders(list);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [email, userId]);

  const history = useMemo(
    () =>
      (orders ?? [])
        .filter((o) => o.id === orderId || wasPaid(o))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [orders, orderId]
  );
  const paid = history.filter(wasPaid);
  const paidBefore = paid.filter((o) => o.id !== orderId);
  const spent = paid.reduce((sum, o) => sum + o.total - (o.refundedAmount ?? 0), 0);
  const thisOne = history.find((o) => o.id === orderId);

  let summary: string;
  if (failed) summary = "No se pudo cargar su historial.";
  else if (!orders) summary = "Buscando sus pedidos…";
  else if (paidBefore.length === 0) summary = thisOne && wasPaid(thisOne) ? "Es su primera compra." : "Todavía no ha pagado ningún pedido.";
  else summary = `${paid.length} ${paid.length === 1 ? "pedido pagado" : "pedidos pagados"} · ${formatCurrency(spent)}`;

  // Sin otras compras no hay lista que mostrar: la orden de arriba ya es la única.
  const showList = paidBefore.length > 0;

  return (
    <div className="flex flex-col gap-1.5 border-t border-border pt-3">
      <div>
        <h3 className="text-xs font-bold text-muted-foreground">Historial de compras</h3>
        <p className="text-[13px] font-semibold">{summary}</p>
      </div>

      {showList && (
        <>
          <ul className="flex flex-col divide-y divide-border">
            {history.slice(0, VISIBLE).map((o) => {
              const isCurrent = o.id === orderId;
              return (
                <li key={o.id} className="flex items-start justify-between gap-2 py-1.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      {isCurrent ? (
                        <>
                          <span className="text-[13px] font-extrabold">{o.orderNumber}</span>
                          <span className="text-xs text-muted-foreground">Esta orden</span>
                        </>
                      ) : (
                        <Link href={`/ordenes/${o.id}`} className="text-[13px] font-extrabold text-primary hover:underline">
                          {o.orderNumber}
                        </Link>
                      )}
                      <OrderStatusChip status={o.status} className="px-2 py-0 text-[11px]" />
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {orderedOn(o)} · {orderPrimaryName(o)}
                    </p>
                  </div>
                  <span className="shrink-0 text-[13px] font-bold">{formatCurrency(o.total)}</span>
                </li>
              );
            })}
          </ul>
          {history.length > VISIBLE && (
            <Link
              href={`/ordenes?vista=all&buscar=${encodeURIComponent(email)}`}
              className="text-xs font-bold text-primary hover:underline"
            >
              Ver todos en Órdenes
            </Link>
          )}
        </>
      )}
    </div>
  );
}
