"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { statsService } from "@/services/stats-service";
import { orderService } from "@/services/order-service";
import { ApiError } from "@/lib/api-client";
import { useCatalogStats } from "@/hooks/use-catalog-stats";
import { timeAgo } from "@/lib/format-date";
import { presetPeriod, type Period } from "@/lib/period";
import { buildPendingCounts, buildWeekColumns } from "@/lib/today";
import { PageHeader } from "@/components/layout/PageHeader";
import { PeriodRangeForm, PeriodSelect } from "@/components/today/PeriodPicker";
import { PendingCard } from "@/components/today/PendingCard";
import { ProductionByDate } from "@/components/today/ProductionByDate";
import {
  PeopleSection,
  ProductsSection,
  SalesKpis,
  SalesSection,
  ShippingSection,
} from "@/components/today/BusinessSections";
import { SectionHead } from "@/components/today/panels";
import { Button } from "@/components/ui/button";
import type { ApiOrder } from "@/types/orders";
import type { ApiStatsDashboard } from "@/types/stats";
import { cn } from "@/lib/utils";

type Pane = "business" | "pending";
type Topic = "all" | "products" | "people" | "shipping";

const PANES: { key: Pane; label: string }[] = [
  { key: "business", label: "Ventas y negocio" },
  { key: "pending", label: "Pendientes" },
];

const TOPICS: { key: Topic; label: string }[] = [
  { key: "all", label: "Todo" },
  { key: "products", label: "Productos" },
  { key: "people", label: "Clientes y pagos" },
  { key: "shipping", label: "Envíos y devoluciones" },
];

interface ReturnsInfo {
  count: number;
  /** Cuántos días lleva esperando la más antigua; `null` mientras se pide su detalle. */
  oldestDays: number | null;
}

const errorBox = "rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive";

/**
 * Hoy (rediseño 2026-12): la pantalla de entrada, solo de Admin y Super Admin.
 * Las tres cifras de ventas van justo debajo del título, con el periodo como
 * menú a su derecha (2026-12-10: es lo que la clienta más ve, y así estaban en
 * el Dashboard de antes); en teléfono también quedan arriba de las pestañas,
 * así que se ven en las dos. Después la gráfica y las órdenes por estatus, lo
 * que toca atender ahora (devoluciones, lo que vence, guías y envíos por
 * hacer) con la producción por fecha de entrega, y al final «Más del negocio»
 * (productos, clientes y pagos, envíos y devoluciones), con el mismo periodo.
 * En teléfono son dos pestañas: «Ventas y negocio» (la primera) y «Pendientes».
 */
export default function TodayPage() {
  const router = useRouter();
  const { catalog, error: catalogError } = useCatalogStats(router);
  const [now] = useState(() => new Date());
  const [pane, setPane] = useState<Pane>("business");
  const [topic, setTopic] = useState<Topic>("all");

  // ---- Lo pendiente: órdenes + devoluciones por responder ----
  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [returns, setReturns] = useState<ReturnsInfo | null>(null);
  const [ordersKey, setOrdersKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const handleError = (err: unknown) => {
      if (cancelled) return;
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setOrdersError(err instanceof ApiError ? err.message : "No se pudieron cargar las órdenes.");
    };

    orderService
      .getOrders()
      .then((all) => {
        if (cancelled) return;
        setOrders(all);
        setOrdersError(null);
      })
      .catch(handleError);

    // La lista de devoluciones no trae cuándo se pidió cada una (solo la orden
    // abierta lo trae): el conteo sale al instante y la antigüedad después.
    orderService
      .getReturnRequests("PENDING")
      .then(async (list) => {
        if (cancelled) return;
        setReturns({ count: list.length, oldestDays: null });
        if (list.length === 0) return;
        const detailed = await Promise.all(list.map((o) => orderService.getOrder(o.id).catch(() => null)));
        if (cancelled) return;
        const created = detailed
          .map((o) => o?.returnRequest?.createdAt)
          .filter((v): v is string => Boolean(v))
          .sort();
        setReturns({ count: list.length, oldestDays: created[0] ? timeAgo(created[0]).days : null });
      })
      .catch(() => {
        // Sin este dato la tarjeta se queda en «—»; el resto de la pantalla sigue.
      });

    return () => {
      cancelled = true;
    };
  }, [router, ordersKey]);

  function retryOrders() {
    setOrdersError(null);
    setOrders(null);
    setReturns(null);
    setOrdersKey((k) => k + 1);
  }

  const counts = useMemo(() => (orders ? buildPendingCounts(orders, now) : null), [orders, now]);
  const columns = useMemo(() => (orders ? buildWeekColumns(orders, now) : null), [orders, now]);

  // ---- Cómo va el negocio: estadísticas del periodo ----
  const [period, setPeriod] = useState<Period>(() => presetPeriod("30"));
  const [rangeOpen, setRangeOpen] = useState(false);
  const [dashboard, setDashboard] = useState<ApiStatsDashboard | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  // Arranca en true para que la primera carga muestre el spinner; los cambios de
  // periodo y «Volver a intentar» lo vuelven a armar desde su evento (hacerlo
  // dentro del efecto sería un setState síncrono, que el lint rechaza).
  const [refreshing, setRefreshing] = useState(true);
  const [statsKey, setStatsKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    statsService
      .getDashboard({ from: period.from.toISOString(), to: period.to.toISOString() })
      .then((data) => {
        if (cancelled) return;
        setDashboard(data);
        setStatsError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        // Sin cifras del periodo nuevo no se deja ver las del anterior: se vería como si fueran de este.
        setDashboard(null);
        setStatsError(err instanceof ApiError ? err.message : "No se pudieron cargar las estadísticas.");
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period, statsKey, router]);

  function changePeriod(next: Period) {
    setRangeOpen(false);
    setRefreshing(true);
    setPeriod(next);
  }

  function retryStats() {
    setStatsError(null);
    setRefreshing(true);
    setStatsKey((k) => k + 1);
  }

  const dateLabel = useMemo(() => {
    const label = now.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [now]);

  const oldestNote =
    returns?.oldestDays == null
      ? null
      : returns.oldestDays === 0
        ? "La más antigua llegó hoy"
        : `La más antigua lleva ${returns.oldestDays} ${returns.oldestDays === 1 ? "día" : "días"}`;

  const show = (t: Exclude<Topic, "all">) => topic === "all" || topic === t;

  return (
    <div className="flex flex-col gap-3.5 md:gap-5">
      {/* ---- Título con el periodo y, justo debajo, las cifras de ventas ---- */}
      <div className="flex flex-col gap-2.5 md:gap-3">
        <PageHeader
          title="Hoy"
          subtitle={dateLabel}
          actions={
            <PeriodSelect
              period={period}
              rangeOpen={rangeOpen}
              onChange={changePeriod}
              onOpenRange={() => setRangeOpen(true)}
            />
          }
        />

        {rangeOpen && <PeriodRangeForm onApply={changePeriod} />}

        {statsError && (
          <div className={cn(errorBox, "flex flex-wrap items-center justify-between gap-3")}>
            <span>
              <strong className="font-bold">No se pudieron cargar las estadísticas.</strong> Lo pendiente sigue
              disponible. <span className="opacity-80">({statsError})</span>
            </span>
            <Button type="button" variant="outline" size="sm" onClick={retryStats}>
              Volver a intentar
            </Button>
          </div>
        )}

        {!dashboard && !statsError && (
          <div className="flex items-center justify-center gap-2 py-6 text-[13px] text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Cargando estadísticas…
          </div>
        )}

        {dashboard && (
          <div className={cn(refreshing && "opacity-60 transition-opacity")}>
            <SalesKpis dashboard={dashboard} />
          </div>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Qué ver"
        className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 md:hidden"
      >
        {PANES.map((p) => (
          <button
            key={p.key}
            type="button"
            role="tab"
            aria-selected={pane === p.key}
            onClick={() => setPane(p.key)}
            className={cn(
              "h-8 rounded-lg text-[13px] font-bold transition-colors",
              pane === p.key ? "bg-card shadow-sm" : "text-muted-foreground"
            )}
          >
            {p.label}
            {p.key === "pending" && Boolean(returns?.count) && (
              <span className="ml-1.5 inline-block size-1.5 -translate-y-0.5 rounded-full bg-destructive" aria-label="Hay devoluciones por responder" />
            )}
          </button>
        ))}
      </div>

      {/* ---- Ventas: la gráfica y las órdenes por estatus ---- */}
      {dashboard && (
        <div className={cn(pane !== "business" && "hidden md:block", refreshing && "opacity-60 transition-opacity")}>
          <SalesSection dashboard={dashboard} />
        </div>
      )}

      {/* ---- Pendientes ---- */}
      <div className={cn("flex flex-col gap-3 md:gap-3.5", pane !== "pending" && "hidden md:flex")}>
        <h2 className="hidden px-0.5 text-base font-black tracking-tight md:block">Esto es lo que toca hoy</h2>

        {ordersError ? (
          <div className={cn(errorBox, "flex flex-wrap items-center justify-between gap-3")}>
            <span>{ordersError}</span>
            <Button type="button" variant="outline" size="sm" onClick={retryOrders}>
              Volver a intentar
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
              <PendingCard
                href="/devoluciones"
                title="Devoluciones por responder"
                count={returns?.count ?? null}
                note={`${oldestNote ?? "Aún sin respuesta"}. Prometemos responder en 24 a 48 h.`}
                shortNote={returns?.count === 0 ? "Todo al día" : (oldestNote ?? "Sin responder")}
                cta="Revisar ahora"
                alertChip={returns && returns.oldestDays !== null && returns.oldestDays >= 3 ? "Fuera de plazo" : undefined}
                hot={returns?.oldestDays != null && returns.oldestDays >= 2}
              />
              <PendingCard
                href={`/produccion?vista=${counts && counts.late > 0 ? "late" : "thisWeek"}`}
                title="Por vencer o atrasados"
                count={counts?.dueSoon ?? null}
                note="Según las 4 semanas prometidas al pagar."
                shortNote="Vencen en 3 días o menos"
                cta="Ver en producción"
                alertChip={counts && counts.late > 0 ? `${counts.late} ${counts.late === 1 ? "atrasado" : "atrasados"}` : undefined}
                hot={Boolean(counts && counts.late > 0)}
              />
              <PendingCard
                href="/ordenes?vista=paid&envio=ex&orden=entrega"
                title="Express por generar guía"
                count={counts?.expressNoGuide ?? null}
                note="Pagados. Al generar la guía pasan a “En proceso”."
                shortNote="Pagadas, sin guía"
                cta="Ver Express"
              />
              <PendingCard
                href="/ordenes?vista=active&envio=std&orden=entrega"
                title="Estándar por enviar"
                count={counts ? counts.standardToStart + counts.standardToSend : null}
                note={`${counts?.standardToStart ?? 0} por empezar y ${counts?.standardToSend ?? 0} por mandar. Las ya enviadas no cuentan.`}
                shortNote={`${counts?.standardToStart ?? 0} por empezar · ${counts?.standardToSend ?? 0} por mandar`}
                cta="Ver Estándar"
              />
            </div>

            <ProductionByDate columns={columns} />
          </>
        )}
      </div>

      {/* ---- Más del negocio ---- */}
      <div className={cn("flex flex-col gap-3 md:gap-3.5", pane !== "business" && "hidden md:flex")}>
        <SectionHead
          title="Más del negocio"
          subtitle={`Mismo periodo que Ventas (${period.label}), menos el catálogo y el saldo de envíos.`}
        />

        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:gap-2 md:overflow-visible md:px-0">
          {TOPICS.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={topic === t.key}
              onClick={() => setTopic(t.key)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
                topic === t.key ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {catalogError && <div className={errorBox}>{catalogError}</div>}

        <div className={cn("flex flex-col gap-4 md:gap-5", refreshing && dashboard && "opacity-60 transition-opacity")}>
          {show("products") && (
            <ProductsSection dashboard={dashboard} catalog={catalog} pendingReturns={returns?.count ?? null} />
          )}
          {dashboard && show("people") && <PeopleSection dashboard={dashboard} />}
          {dashboard && show("shipping") && <ShippingSection dashboard={dashboard} />}
        </div>

        <p className="text-xs text-muted-foreground">
          Las cifras de catálogo vienen directo del inventario. Las de ventas, de las estadísticas del periodo
          elegido ({period.label}).
        </p>
      </div>
    </div>
  );
}
