"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2, Printer } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { orderService } from "@/services/order-service";
import type { ApiOrder } from "@/types/orders";
import { Button } from "@/components/ui/button";
import { OrderPrintSheet } from "@/components/orders/OrderPrintSheet";

/**
 * Resumen de pedido para meter dentro del paquete. Nunca lleva precios ni
 * notas internas (`adminNotes`) — lo ve la compradora — solo lo que ayuda a
 * verificar el empaque: a quién va, qué lleva y en qué talla/color.
 */
export default function OrderPrintPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<ApiOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const printed = useRef(false);

  useEffect(() => {
    let cancelled = false;
    orderService
      .getOrder(params.id)
      .then((data) => {
        if (!cancelled) setOrder(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "No se pudo cargar la orden.");
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, router]);

  // Abre el diálogo de impresión solo una vez, cuando ya hay datos y el logo
  // cargó (si no, saldría un hueco donde va la marca).
  useEffect(() => {
    if (order && logoLoaded && !printed.current) {
      printed.current = true;
      window.print();
    }
  }, [order, logoLoaded]);

  if (error) {
    return <p className="p-8 text-sm text-destructive">{error}</p>;
  }

  if (!order) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return (
    <div className="min-h-svh bg-muted/40 py-6 print:bg-white print:py-0">
      <style>{`@page { size: letter; margin: 14mm; }`}</style>

      <div className="mx-auto mb-4 flex max-w-[8.5in] items-center justify-end gap-2 px-4 print:hidden">
        <Button type="button" variant="outline" onClick={() => window.close()}>
          Cerrar
        </Button>
        <Button type="button" onClick={() => window.print()}>
          <Printer className="size-4" />
          Imprimir
        </Button>
      </div>

      <OrderPrintSheet order={order} onLogoReady={() => setLogoLoaded(true)} />
    </div>
  );
}
