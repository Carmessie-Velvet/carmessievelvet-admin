"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Printer } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { orderService } from "@/services/order-service";
import type { ApiOrder } from "@/types/orders";
import { Button } from "@/components/ui/button";
import { OrderPrintSheet } from "@/components/orders/OrderPrintSheet";

/** Máximo de hojas por tanda: cada una es una llamada a la API y una página impresa. */
const MAX_SHEETS = 50;

/**
 * Los resúmenes de varias órdenes en un solo trabajo de impresión (una hoja
 * por orden), para las que se eligieron en la lista: `/ordenes/imprimir?ids=a,b,c`.
 */
function BulkPrint() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ids = (searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, MAX_SHEETS);
  const idsKey = ids.join(",");

  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logosLoaded, setLogosLoaded] = useState(0);
  const printed = useRef(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all(idsKey.split(",").filter(Boolean).map((id) => orderService.getOrder(id)))
      .then((data) => {
        if (!cancelled) setOrders(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "No se pudieron cargar las órdenes.");
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey, router]);

  // Abre el diálogo de impresión una sola vez, cuando ya cargaron los datos y los logos.
  useEffect(() => {
    if (orders && orders.length > 0 && logosLoaded >= orders.length && !printed.current) {
      printed.current = true;
      window.print();
    }
  }, [orders, logosLoaded]);

  if (ids.length === 0) {
    return <p className="p-8 text-sm text-muted-foreground">No se eligió ninguna orden para imprimir.</p>;
  }
  if (error) return <p className="p-8 text-sm text-destructive">{error}</p>;
  if (!orders) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-svh bg-muted/40 py-6 print:bg-white print:py-0">
      <style>{`@page { size: letter; margin: 14mm; }`}</style>

      <div className="mx-auto mb-4 flex max-w-[8.5in] items-center justify-between gap-2 px-4 print:hidden">
        <p className="text-sm text-muted-foreground">
          {orders.length} {orders.length === 1 ? "resumen" : "resúmenes"}, uno por hoja
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => window.close()}>
            Cerrar
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="size-4" />
            Imprimir
          </Button>
        </div>
      </div>

      {orders.map((order, i) => (
        <OrderPrintSheet
          key={order.id}
          order={order}
          onLogoReady={() => setLogosLoaded((n) => n + 1)}
          className={i < orders.length - 1 ? "mb-6 break-after-page print:mb-0" : ""}
        />
      ))}
    </div>
  );
}

export default function BulkOrderPrintPage() {
  return (
    <Suspense fallback={null}>
      <BulkPrint />
    </Suspense>
  );
}
