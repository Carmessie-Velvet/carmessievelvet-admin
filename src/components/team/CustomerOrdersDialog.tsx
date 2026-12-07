"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { orderService } from "@/services/order-service";
import { formatCurrency } from "@/lib/format-currency";
import { wasPaid } from "@/lib/order-view";
import { OrderStatusChip } from "@/components/orders/OrderStatusChip";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ApiUser } from "@/types/users";
import type { ApiOrder, OrderItem } from "@/types/orders";

/** «Corset Vino Satinado» o «Corset Vino Satinado ×2». */
function itemLabel(item: OrderItem): string {
  return item.quantity > 1 ? `${item.productName} ×${item.quantity}` : item.productName;
}

function orderedOn(order: ApiOrder): string {
  return new Date(order.createdAt).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Las compras de una cuenta de la lista: cuántos pedidos pagados lleva, cuánto
 * (sin contar reembolsos) y cada pedido con su fecha, qué pidió y en qué
 * estatus quedó, del más reciente al más viejo. Cada folio abre esa orden.
 * Solo cuentan los pedidos que de verdad se pagaron: un carrito abandonado o
 * una orden cancelada antes de pagar no es una compra.
 *
 * Se pide por correo y por `userId` (`getOrdersByCustomer`), así que una
 * compra hecha como invitada con el mismo correo también sale. Se monta con
 * `key={user.id}` desde la lista para que cada cuenta empiece de cero.
 */
export function CustomerOrdersDialog({ target, onClose }: { target: ApiUser; onClose: () => void }) {
  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    orderService
      .getOrdersByCustomer(target.email, target.id)
      .then((list) => {
        if (!cancelled) setOrders(list);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [target.email, target.id]);

  const paid = useMemo(
    () => (orders ?? []).filter(wasPaid).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [orders]
  );
  const spent = paid.reduce((sum, o) => sum + o.total - (o.refundedAmount ?? 0), 0);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Compras de {target.firstName} {target.lastName}
          </DialogTitle>
          <DialogDescription className="break-all">{target.email}</DialogDescription>
        </DialogHeader>

        {failed ? (
          <p className="rounded-lg bg-chip-red px-3 py-2.5 text-sm font-bold text-chip-red-fg" role="alert">
            No se pudieron cargar sus compras. Cierra e intenta de nuevo.
          </p>
        ) : !orders ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Buscando sus pedidos…
          </div>
        ) : paid.length === 0 ? (
          <p className="rounded-lg bg-muted/60 px-3 py-4 text-center text-sm text-muted-foreground">Todavía no ha hecho ningún pedido pagado.</p>
        ) : (
          <>
            <p className="text-[13px] font-semibold">
              {paid.length} {paid.length === 1 ? "pedido pagado" : "pedidos pagados"} · {formatCurrency(spent)}
              <span className="font-normal text-muted-foreground"> (sin contar reembolsos)</span>
            </p>
            <ul className="-mx-1 flex max-h-[55vh] flex-col divide-y divide-border overflow-y-auto px-1">
              {paid.map((o) => (
                <li key={o.id} className="flex items-start justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <Link href={`/ordenes/${o.id}`} className="text-sm font-extrabold text-primary hover:underline">
                        {o.orderNumber}
                      </Link>
                      <OrderStatusChip status={o.status} className="px-2 py-0 text-[11px]" />
                      <span className="text-xs text-muted-foreground">{orderedOn(o)}</span>
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{o.items.map(itemLabel).join(" · ")}</p>
                  </div>
                  <span className="shrink-0 text-sm font-bold">{formatCurrency(o.total)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
