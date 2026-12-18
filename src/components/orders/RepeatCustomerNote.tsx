"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Repeat2 } from "lucide-react";
import { OrderStatusChip } from "@/components/orders/OrderStatusChip";
import { timeAgo } from "@/lib/format-date";
import { customerKeys, previousOrdersOf } from "@/lib/repeat-customer";
import { orderService } from "@/services/order-service";
import type { ApiOrder } from "@/types/orders";

/**
 * «Clienta recurrente»: si la clienta de esta orden ya había pedido, lo dice con los
 * folios de sus pedidos anteriores (cada uno abre su detalle). Reemplaza la nota que
 * el equipo escribía a mano en su Excel. Se busca por el teléfono y por el correo de
 * la orden (y su cuenta, si tiene); si no hay nada o la búsqueda falla, no se muestra
 * nada — es un dato de apoyo, no debe estorbar la orden.
 */
export function RepeatCustomerNote({ order }: { order: ApiOrder }) {
  const [previous, setPrevious] = useState<ApiOrder[]>([]);

  useEffect(() => {
    let cancelled = false;
    const keys = customerKeys(order);
    if (keys.length === 0) return;
    const phone = order.customerPhone ?? order.shippingAddress?.phone;
    Promise.all([
      phone ? orderService.getOrdersByPhone(phone).catch(() => [] as ApiOrder[]) : Promise.resolve([] as ApiOrder[]),
      order.email ? orderService.getOrdersByCustomer(order.email, order.userId).catch(() => [] as ApiOrder[]) : Promise.resolve([] as ApiOrder[]),
    ]).then(([byPhone, byEmail]) => {
      if (cancelled) return;
      const all = new Map<string, ApiOrder>();
      for (const o of [...byPhone, ...byEmail]) all.set(o.id, o);
      setPrevious(previousOrdersOf(order, [...all.values()]));
    });
    return () => {
      cancelled = true;
    };
  }, [order]);

  if (previous.length === 0) return null;
  const shown = previous.slice(0, 4);

  return (
    <div className="mt-2 rounded-xl bg-chip-plum/40 px-3 py-2 text-sm">
      <p className="flex items-center gap-1.5 font-bold">
        <Repeat2 className="size-4" aria-hidden />
        Clienta recurrente
        <span className="font-medium text-muted-foreground">
          · {previous.length === 1 ? "ya pidió 1 vez antes" : `ya pidió ${previous.length} veces antes`}
        </span>
      </p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {shown.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Link href={`/ordenes/${o.id}`} className="font-extrabold underline-offset-2 hover:underline">
              {o.orderNumber}
            </Link>
            <OrderStatusChip status={o.status} className="px-2 py-0 text-[11px]" />
            <span className="text-xs text-muted-foreground">{timeAgo(o.createdAt).label.toLowerCase()}</span>
          </li>
        ))}
      </ul>
      {previous.length > shown.length && (
        <p className="mt-1 text-xs text-muted-foreground">y {previous.length - shown.length} más</p>
      )}
    </div>
  );
}
