"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Printer } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { orderService } from "@/services/order-service";
import {
  buildProductionGrid,
  cleanDay,
  describeOrderedRange,
  describeOrderLines,
  matchesOrderedRange,
  matchesProductionTab,
  PRODUCTION_TABS,
  type ProductionTab,
} from "@/lib/production";
import { compareByDue } from "@/lib/order-view";
import { dueInfo } from "@/lib/lead-time";
import { ProductionGridTable } from "@/components/production/ProductionGridTable";
import { Button } from "@/components/ui/button";
import type { ApiOrder } from "@/types/orders";

/**
 * La hoja de taller en papel: `/produccion/imprimir?vista=thisWeek` (y, si se
 * acotó por el día en que se hicieron los pedidos, `&desde=2026-12-01&hasta=2026-12-15`). Arriba
 * la tabla de prendas por talla; abajo, orden por orden, qué lleva cada una y
 * para cuándo — de la que vence antes a la que vence después.
 */
function WorkshopSheet() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get("vista");
  const tab: ProductionTab = PRODUCTION_TABS.some((t) => t.key === requested)
    ? (requested as ProductionTab)
    : "all";
  const tabLabel = PRODUCTION_TABS.find((t) => t.key === tab)?.label ?? "";
  const from = cleanDay(searchParams.get("desde"));
  const to = cleanDay(searchParams.get("hasta"));

  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const printed = useRef(false);

  useEffect(() => {
    let cancelled = false;
    orderService
      .getOrders()
      .then((all) => {
        if (!cancelled) setOrders(all);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError("No se pudieron cargar las órdenes.");
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const tabOrders = useMemo(
    () =>
      (orders ?? [])
        .filter((o) => matchesProductionTab(o, tab, now) && matchesOrderedRange(o, { from, to }))
        .sort((a, b) => compareByDue(a, b, now)),
    [orders, tab, from, to, now]
  );
  const rangeText = describeOrderedRange({ from, to }, now);
  const grid = useMemo(() => buildProductionGrid(tabOrders, now), [tabOrders, now]);

  // Abre el diálogo de impresión una sola vez, cuando ya cargaron los datos.
  useEffect(() => {
    if (orders && !printed.current) {
      printed.current = true;
      window.print();
    }
  }, [orders]);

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
          Hoja de taller · {tabLabel}
          {rangeText ? ` · pedidos hechos ${rangeText}` : ""}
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

      <article className="mx-auto max-w-[8.5in] bg-white px-8 py-7 text-[13px] text-black shadow-sm print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-end justify-between gap-4 border-b-2 border-black pb-3">
          <div>
            <p className="text-xs font-bold tracking-widest uppercase">Carmessie Velvet</p>
            <h1 className="text-2xl font-black">Hoja de taller · {tabLabel}</h1>
            {rangeText && <p className="text-sm font-bold">Pedidos hechos {rangeText}</p>}
          </div>
          <p className="text-right text-xs">
            Impresa el{" "}
            {now.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" })}
            <br />
            <strong>{grid.grandTotal} piezas</strong> · {tabOrders.length} {tabOrders.length === 1 ? "orden" : "órdenes"}
          </p>
        </header>

        {grid.rows.length === 0 ? (
          <p className="py-10 text-center">No hay nada pendiente en esta vista.</p>
        ) : (
          <>
            <section className="mt-4 break-inside-avoid">
              <h2 className="mb-1 text-sm font-black">Prendas por talla</h2>
              <ProductionGridTable grid={grid} />
            </section>

            <section className="mt-6">
              <h2 className="mb-1 text-sm font-black">Orden por orden</h2>
              <table className="w-full border-collapse text-[12px]">
                <thead>
                  <tr className="border-b border-black text-left">
                    <th className="py-1 pr-2 font-bold">Orden</th>
                    <th className="py-1 pr-2 font-bold">Clienta</th>
                    <th className="py-1 pr-2 font-bold">Entrega</th>
                    <th className="py-1 font-bold">Lleva</th>
                  </tr>
                </thead>
                <tbody>
                  {tabOrders.map((o) => {
                    const due = dueInfo(o, now);
                    return (
                      <tr key={o.id} className="break-inside-avoid border-b border-black/20 align-top">
                        <td className="py-1.5 pr-2 font-bold whitespace-nowrap">
                          {o.orderNumber}
                          {o.paymentMode === "TRANSFER" && <span className="font-normal"> · apartado</span>}
                        </td>
                        <td className="py-1.5 pr-2">{o.shippingAddress?.fullName ?? o.customerName ?? "—"}</td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          {due ? due.date.toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "—"}
                          {due && due.days < 0 && <span className="font-bold"> · atrasada</span>}
                        </td>
                        <td className="py-1.5">
                          {describeOrderLines(o).map((line) => (
                            <div key={line}>{line}</div>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </>
        )}
      </article>
    </div>
  );
}

export default function WorkshopSheetPage() {
  return (
    <Suspense fallback={null}>
      <WorkshopSheet />
    </Suspense>
  );
}
