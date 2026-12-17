"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Loader2, Package } from "lucide-react";
import { orderService } from "@/services/order-service";
import { formatCurrency } from "@/lib/format-currency";
import { timeAgo } from "@/lib/format-date";
import { TRANSFER_OPEN_STATUSES } from "@/lib/order-view";
import { OrderStatusChip } from "@/components/orders/OrderStatusChip";
import { Card } from "@/components/ui/card";
import type { ApiOrder, OrderItem, OrderStatus } from "@/types/orders";
import { cn } from "@/lib/utils";

/** Cuánto se tarda en volver a pedir los pedidos: un comprobante nuevo o una aprobación cambian el estado mientras se chatea. */
const REFRESH_MS = 30_000;

/** Sin expandir se ve solo el más importante; el resto queda a un toque. */
const VISIBLE_COLLAPSED = 1;

function itemLabel(item: OrderItem): string {
  return item.quantity > 1 ? `${item.productName} ×${item.quantity}` : item.productName;
}

/** Un apartado que aún no se liquida está «abierto»: es lo que se atiende, y va primero. */
function isOpen(order: ApiOrder): boolean {
  return order.paymentMode === "TRANSFER" && TRANSFER_OPEN_STATUSES.includes(order.status);
}

/** Lo que le toca al equipo ahora (confirmar un borrador, validar un comprobante) va antes que lo que espera a la clienta. */
const TEAM_TURN: OrderStatus[] = ["PENDING_APPROVAL", "DEPOSIT_UNDER_REVIEW", "BALANCE_UNDER_REVIEW"];

/** 0 = le toca al equipo, 1 = otro apartado abierto, 2 = lo demás. */
function priority(order: ApiOrder): number {
  if (TEAM_TURN.includes(order.status)) return 0;
  return isOpen(order) ? 1 : 2;
}

/**
 * Los apartados y pedidos de la clienta con la que se está chateando, a la vista
 * en la propia conversación (antes había que salir a Órdenes y buscar su número).
 * Se piden por el teléfono de la conversación, así que salen los apartados que se
 * tomaron por WhatsApp o a mano con ese número — no las compras que hizo en la
 * tienda con su cuenta o su correo, que no llevan teléfono de contacto.
 *
 * Primero lo que le toca al equipo (borrador por confirmar, comprobante por
 * validar), luego los demás apartados abiertos (esperando anticipo, en
 * elaboración, listo para liquidar…) y al final lo demás, del más reciente al más
 * viejo en cada grupo. Colapsado enseña solo el primero; «Ver los otros» abre la lista.
 */
export function CustomerOrdersCard({ phone }: { phone: string }) {
  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    function load() {
      orderService
        .getOrdersByPhone(phone)
        .then((list) => {
          if (cancelled) return;
          setOrders(list);
          setFailed(false);
        })
        .catch(() => {
          // Un fallo al refrescar no borra lo que ya se ve; solo avisa si nunca cargó.
          if (!cancelled) setFailed(true);
        });
    }
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [phone]);

  const sorted = useMemo(
    () =>
      [...(orders ?? [])].sort(
        (a, b) => priority(a) - priority(b) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [orders]
  );
  const openCount = sorted.filter(isOpen).length;
  const visible = expanded ? sorted : sorted.slice(0, VISIBLE_COLLAPSED);
  const hidden = sorted.length - visible.length;
  const searchHref = `/ordenes?vista=all&buscar=${encodeURIComponent(phone.replace(/\D/g, "").slice(-10))}`;

  return (
    <Card className="shrink-0 gap-2 px-4 py-3 max-md:gap-1 max-md:px-3 max-md:py-2" aria-label="Pedidos y apartados de esta clienta">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[13px] font-black">
          <Package className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>
            Pedidos y apartados<span className="max-md:hidden"> de esta clienta</span>
          </span>
          {orders && orders.length > 0 && <span className="font-medium text-muted-foreground">· {orders.length}</span>}
        </h2>
        <span className="ml-auto flex items-center gap-2">
          {openCount > 0 && (
            <span className="text-xs font-bold text-chip-amber-fg">
              {openCount} {openCount === 1 ? "abierto" : "abiertos"}
            </span>
          )}
          {sorted.length > 0 && (
            // Teléfono: abre y cierra desde el título para no gastar un renglón del chat.
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
              className="-my-2 -mr-2 inline-flex size-10 items-center justify-center rounded-md text-primary md:hidden"
              aria-label={expanded ? "Ver menos pedidos" : "Ver todos sus pedidos"}
            >
              <ChevronDown className={cn("size-5 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
            </button>
          )}
        </span>
      </div>

      {failed && !orders ? (
        <p className="text-[13px] text-muted-foreground">
          No se pudieron cargar sus pedidos.{" "}
          <Link href={searchHref} className="font-bold text-primary hover:underline">
            Búscalos en Órdenes
          </Link>
          .
        </p>
      ) : !orders ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          Buscando sus pedidos…
        </p>
      ) : sorted.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Todavía no tiene apartados ni pedidos con este número.</p>
      ) : (
        <>
          <ul className={cn("flex flex-col divide-y divide-border", expanded && "max-md:max-h-[35dvh] max-md:overflow-y-auto max-md:overscroll-contain")}>
            {visible.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/ordenes/${order.id}`}
                  className={cn("flex items-start justify-between gap-3 py-2 hover:bg-muted/50", !expanded && "max-md:items-center max-md:py-1")}
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-extrabold">{order.orderNumber}</span>
                      <OrderStatusChip status={order.status} className="px-2 py-0 text-[11px]" />
                    </span>
                    <span className={cn("line-clamp-1 block text-xs text-muted-foreground", !expanded && "max-md:hidden")}>
                      {order.items.map(itemLabel).join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold">{formatCurrency(order.total)}</span>
                    <span className={cn("block text-xs text-muted-foreground", !expanded && "max-md:hidden")}>{timeAgo(order.createdAt).label}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className={cn("flex flex-wrap items-center justify-between gap-2", !expanded && "max-md:hidden")}>
            {sorted.length > VISIBLE_COLLAPSED ? (
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex h-9 items-center gap-1 rounded-md text-[13px] font-bold text-primary hover:underline max-md:invisible md:h-8"
              >
                {expanded ? "Ver menos" : `Ver ${hidden === 1 ? "el otro" : `los otros ${hidden}`}`}
                <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
              </button>
            ) : (
              <span />
            )}
            <Link href={searchHref} className="text-xs font-bold text-primary hover:underline">
              Abrir en Órdenes
            </Link>
          </div>
        </>
      )}
    </Card>
  );
}
