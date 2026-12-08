"use client";

import { useEffect, useState } from "react";
import { orderService } from "@/services/order-service";
import { compareByDue } from "@/lib/order-view";
import { readOrdersNav, type OrdersNavItem } from "@/lib/orders-nav";

export interface OrderNeighbors {
  prev: OrdersNavItem | null;
  next: OrdersNavItem | null;
  /** Posición de esta orden en la lista (1-based) y cuántas hay; `null` si no está en ninguna. */
  position: { index: number; total: number } | null;
  /** Cómo se llama la lista que se recorre ("Activas", "Atrasadas"…). */
  label: string;
}

const EMPTY: OrderNeighbors = { prev: null, next: null, position: null, label: "Órdenes" };

function neighborsIn(items: OrdersNavItem[], orderId: string, label: string): OrderNeighbors | null {
  const index = items.findIndex((i) => i.id === orderId);
  if (index === -1) return null;
  return {
    prev: index > 0 ? items[index - 1] : null,
    next: index < items.length - 1 ? items[index + 1] : null,
    position: { index: index + 1, total: items.length },
    label,
  };
}

/**
 * La orden anterior y la siguiente dentro de la lista que se estaba viendo
 * (la guardó `/ordenes` al abrir la orden, con su filtro). Si se llegó por un
 * enlace directo —o la orden no está en esa lista— cae a la vista «Activas»,
 * ordenada como en la lista: primero las que vencen antes.
 */
export function useOrderNeighbors(orderId: string): OrderNeighbors {
  const [neighbors, setNeighbors] = useState<OrderNeighbors>(EMPTY);

  useEffect(() => {
    let cancelled = false;

    const saved = readOrdersNav();
    const fromSaved = saved ? neighborsIn(saved.items, orderId, saved.label) : null;
    if (fromSaved) {
      // Un estado derivado de sessionStorage, que solo se lee en el navegador.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNeighbors(fromSaved);
      return;
    }

    const now = new Date();
    orderService
      .getOrders()
      .then((all) => {
        if (cancelled) return;
        const items = all
          .filter((o) => o.status === "PAID" || o.status === "PROCESSING")
          .sort((a, b) => compareByDue(a, b, now))
          .map((o) => ({ id: o.id, folio: o.orderNumber }));
        setNeighbors(neighborsIn(items, orderId, "Activas") ?? EMPTY);
      })
      .catch(() => {
        // Las flechas son un atajo: sin ellas la orden se usa igual.
      });

    return () => {
      cancelled = true;
    };
  }, [orderId]);

  return neighbors;
}
