"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CheckCheck, Download, Loader2, Printer } from "lucide-react";
import { orderService } from "@/services/order-service";
import { ApiError } from "@/lib/api-client";
import { exportProductionReport } from "@/lib/export-production-report";
import { dueInfo } from "@/lib/lead-time";
import { canOperateOrders } from "@/lib/nav-access";
import { DUE_TEXT_CLASS, orderTotalPieces } from "@/lib/order-view";
import {
  buildProductionGrid,
  cleanDay,
  describeOrderedRange,
  describeSelection,
  hasOrderedRange,
  matchesOrderedRange,
  matchesProductionTab,
  NO_ORDERED_RANGE,
  ordersForSelection,
  PRODUCTION_TABS,
  type OrderedRange,
  type ProductionSelection,
  type ProductionTab,
} from "@/lib/production";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProductionGridTable } from "@/components/production/ProductionGridTable";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/status-chip";
import { useAuth } from "@/context/auth-context";
import type { ApiOrder } from "@/types/orders";
import { cn } from "@/lib/utils";

/**
 * Producción (rediseño 2026-12): lo que hay que coser, por prenda y talla,
 * según la fecha que se le prometió a cada clienta (pago + 4 semanas, 6 en el
 * Buen Fin). Entran también los apartados con el anticipo aprobado y la pieza
 * sin terminar: ahí mismo se marca «Pieza lista» para pedirle a la clienta que
 * liquide. Cada cantidad se puede tocar para ver de qué órdenes sale. Se
 * puede acotar a los pedidos hechos entre dos fechas (`?desde=2026-12-01&hasta=…`
 * también funciona en el enlace). La ven el equipo con acceso completo y Ventas.
 */
export default function ProductionPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      }
    >
      <ProductionView />
    </Suspense>
  );
}

function ProductionView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { confirm } = useConfirmDialog();
  const canOperate = canOperateOrders(user?.roles ?? []);
  const [readyBusy, setReadyBusy] = useState<string | null>(null);
  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<ProductionTab>(() => {
    // `/produccion?vista=late` (así abre «Hoy») llega con la vista elegida.
    const requested = searchParams.get("vista");
    return PRODUCTION_TABS.find((t) => t.key === requested)?.key ?? "all";
  });
  const [range, setRange] = useState<OrderedRange>(() => ({
    from: cleanDay(searchParams.get("desde")),
    to: cleanDay(searchParams.get("hasta")),
  }));
  const [selection, setSelection] = useState<ProductionSelection | null>(null);
  const [exporting, setExporting] = useState(false);
  const [now] = useState(() => new Date());
  const panelRef = useRef<HTMLDivElement>(null);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError("No se pudieron cargar las órdenes.");
    },
    [router]
  );

  useEffect(() => {
    let cancelled = false;
    orderService
      .getOrders()
      .then((all) => {
        if (!cancelled) setOrders(all);
      })
      .catch((err: unknown) => {
        if (!cancelled) handleError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [handleError]);

  // El rango (día en que se hizo el pedido) acota todo lo demás: las cuentas de cada vista, la tabla y lo que se imprime o exporta.
  const rangeOrders = useMemo(() => (orders ?? []).filter((o) => matchesOrderedRange(o, range)), [orders, range]);

  const counts = useMemo(() => {
    const result = {} as Record<ProductionTab, number>;
    for (const t of PRODUCTION_TABS) {
      result[t.key] = rangeOrders.filter((o) => matchesProductionTab(o, t.key, now)).length;
    }
    return result;
  }, [rangeOrders, now]);

  const tabOrders = useMemo(
    () => rangeOrders.filter((o) => matchesProductionTab(o, tab, now)),
    [rangeOrders, tab, now]
  );
  const grid = useMemo(() => buildProductionGrid(tabOrders, now), [tabOrders, now]);
  const lateCount = useMemo(
    () => tabOrders.filter((o) => (dueInfo(o, now)?.days ?? 0) < 0).length,
    [tabOrders, now]
  );
  const panelOrders = useMemo(() => ordersForSelection(grid, selection), [grid, selection]);
  const panelPieces = panelOrders.reduce((sum, o) => sum + o.pieces, 0);
  const tabLabel = PRODUCTION_TABS.find((t) => t.key === tab)?.label ?? "";
  const rangeText = describeOrderedRange(range, now);

  function pickTab(next: ProductionTab) {
    setTab(next);
    setSelection(null);
  }

  function pickRange(next: OrderedRange) {
    setRange(next);
    setSelection(null);
  }

  function pickSelection(next: ProductionSelection | null) {
    setSelection(next);
    // En pantallas angostas el panel queda debajo de la tabla: llevarlo a la vista.
    if (next && window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  // Marcar un apartado como terminado: le avisa a la clienta por WhatsApp que ya puede
  // liquidar y empieza a correr su plazo, así que pide confirmación. Es para toda la
  // orden, aunque el panel esté acotado a una talla.
  async function markReady(row: { orderId: string; orderNumber: string; customer: string }) {
    const order = orders?.find((o) => o.id === row.orderId);
    const pieces = order ? orderTotalPieces(order) : null;
    const confirmed = await confirm({
      title: `¿Ya está terminada la orden ${row.orderNumber}?`,
      description:
        `Se le avisa a ${row.customer} por WhatsApp que ya puede liquidar su saldo y empieza a correr su plazo. ` +
        `Es para toda la orden${pieces ? ` (${pieces} ${pieces === 1 ? "pieza" : "piezas"})` : ""}, no solo lo que ves aquí. No se puede deshacer.`,
      confirmLabel: "Sí, pedir liquidación",
      cancelLabel: "Todavía no",
    });
    if (!confirmed) return;
    setReadyBusy(row.orderId);
    try {
      const updated = await orderService.markOrderReady(row.orderId);
      // Ya no es de producción (pasa a «Listo para liquidar»): sale de las cuentas y de la tabla.
      setOrders((prev) => prev?.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)) ?? prev);
      setSelection(null);
      toast.success(`${row.orderNumber}: se le pidió a la clienta liquidar su saldo y ya corre su plazo.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo marcar como terminada.");
    } finally {
      setReadyBusy(null);
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      const count = await exportProductionReport(tabOrders, {
        from: new Date(0),
        to: new Date(8.64e15),
        label: `Producción · ${tabLabel}${rangeText ? ` · pedidos ${rangeText}` : ""}`,
      });
      toast.success(`Excel generado: ${count} ${count === 1 ? "orden" : "órdenes"} (${tabLabel.toLowerCase()}).`);
    } catch {
      toast.error("No se pudo generar el Excel.");
    } finally {
      setExporting(false);
    }
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        {error}
      </div>
    );
  }

  if (!orders) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Producción" subtitle="Cargando…" />
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      </div>
    );
  }

  const empty = grid.rows.length === 0;
  const printParams = new URLSearchParams({ vista: tab });
  if (range.from) printParams.set("desde", range.from);
  if (range.to) printParams.set("hasta", range.to);

  return (
    <div className="flex flex-col gap-3.5 md:gap-4">
      <PageHeader
        title="Producción"
        subtitle={
          rangeText ? `Lo que hay que coser de los pedidos hechos ${rangeText}.` : "Lo que hay que coser, según la fecha prometida."
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-1.5 px-2.5 md:h-8"
              aria-label="Exportar Excel"
              title="Exportar Excel"
              disabled={exporting || empty}
              onClick={handleExport}
            >
              {exporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              <span className="hidden md:inline">Exportar Excel</span>
            </Button>
            <Link
              href={`/produccion/imprimir?${printParams.toString()}`}
              target="_blank"
              rel="noopener"
              aria-disabled={empty}
              aria-label="Imprimir hoja de taller"
              title="Imprimir hoja de taller"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-9 gap-1.5 px-2.5 md:h-8",
                empty && "pointer-events-none opacity-50"
              )}
            >
              <Printer className="size-4" />
              <span className="hidden md:inline">Imprimir hoja de taller</span>
            </Link>
          </>
        }
      />

      <Card className="grid grid-cols-3 divide-x divide-border py-0">
        {[
          { label: "Piezas a coser", value: grid.grandTotal },
          { label: "Órdenes", value: tabOrders.length },
          { label: "Atrasadas", value: lateCount, alert: lateCount > 0 },
        ].map((st) => (
          <div
            key={st.label}
            className="flex flex-col px-3 py-2 md:flex-row md:items-baseline md:justify-between md:gap-3 md:px-4 md:py-2.5"
          >
            <p className="order-2 text-[11px] font-semibold text-muted-foreground md:order-1 md:text-xs">{st.label}</p>
            <p
              className={cn(
                "order-1 text-xl font-black tracking-tight md:order-2 md:text-lg",
                st.alert && "text-chip-red-fg"
              )}
            >
              {st.value}
            </p>
          </div>
        ))}
      </Card>

      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:gap-2 md:overflow-visible md:px-0">
        {PRODUCTION_TABS.map((t) => {
          const on = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => pickTab(t.key)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
                on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
              )}
            >
              {t.label} · {counts[t.key]}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="grid w-full grid-cols-2 gap-2 md:flex md:w-auto md:items-center md:gap-3">
          <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted-foreground md:flex-row md:items-center md:gap-2">
            Pedidos hechos desde
            <Input
              type="date"
              value={range.from}
              max={range.to || undefined}
              onChange={(e) => pickRange({ ...range, from: e.target.value })}
              className="h-10 md:h-9 md:w-40"
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted-foreground md:flex-row md:items-center md:gap-2">
            Hasta
            <Input
              type="date"
              value={range.to}
              min={range.from || undefined}
              onChange={(e) => pickRange({ ...range, to: e.target.value })}
              className="h-10 md:h-9 md:w-40"
            />
          </label>
        </div>
        {hasOrderedRange(range) && (
          <Button type="button" variant="ghost" size="sm" onClick={() => pickRange(NO_ORDERED_RANGE)}>
            Quitar fechas
          </Button>
        )}
      </div>

      {empty ? (
        <Card className="items-center px-6 py-12 text-center">
          <p className="text-sm font-bold">
            {hasOrderedRange(range) ? "No hay nada pendiente de pedidos hechos en esas fechas." : "No hay nada pendiente en esta vista."}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {hasOrderedRange(range)
              ? "Prueba con otro rango o quita las fechas para ver todo."
              : "Aquí aparecen las órdenes pagadas y los apartados con anticipo aprobado que todavía no salen del taller."}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:gap-4 lg:grid-cols-[1fr_340px] lg:items-start">
          <Card className="gap-1 px-3 py-3 md:px-5">
            <ProductionGridTable grid={grid} selection={selection} onSelect={pickSelection} />
            <p className="pt-1 text-xs text-muted-foreground">Toca una cantidad para ver de qué órdenes sale.</p>
          </Card>

          <div ref={panelRef} className="scroll-mt-20 lg:sticky lg:top-4">
            <Card className="gap-2 px-4 py-3 md:px-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[13px] leading-snug font-black">{describeSelection(grid, selection)}</h2>
                  <p className="text-xs text-muted-foreground">
                    {panelPieces} {panelPieces === 1 ? "pieza" : "piezas"} · {panelOrders.length}{" "}
                    {panelOrders.length === 1 ? "orden" : "órdenes"}
                  </p>
                </div>
                {selection && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    onClick={() => setSelection(null)}
                  >
                    Ver todo
                  </Button>
                )}
              </div>
              <ul className="flex flex-col divide-y divide-border">
                {panelOrders.map((o) => (
                  <li key={o.orderId}>
                    <Link
                      href={`/ordenes/${o.orderId}`}
                      className="flex items-center justify-between gap-3 py-2 text-[13px] hover:bg-muted/50"
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-extrabold">
                          {o.orderNumber}
                          {o.isTransfer && (
                            <StatusChip tone="plum" className="px-2 py-0 text-[11px] font-bold">
                              Apartado
                            </StatusChip>
                          )}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{o.customer}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        {o.due && (
                          <span className={cn("block text-xs font-bold", DUE_TEXT_CLASS[o.due.tone])}>
                            {o.due.label}
                          </span>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          {o.pieces} {o.pieces === 1 ? "pieza" : "piezas"}
                        </span>
                      </span>
                    </Link>
                    {o.isTransfer && o.status === "RESERVED" && canOperate && (
                      <div className="pb-2.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 gap-1.5 md:h-8"
                          disabled={readyBusy !== null}
                          onClick={() => void markReady(o)}
                        >
                          {readyBusy === o.orderId ? (
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <CheckCheck className="size-4" aria-hidden="true" />
                          )}
                          Pieza lista · pedir liquidación
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
