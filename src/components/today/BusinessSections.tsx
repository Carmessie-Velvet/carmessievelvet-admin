"use client";

import { useMemo } from "react";
import { formatCurrency } from "@/lib/format-currency";
import { OrderStatusChip } from "@/components/orders/OrderStatusChip";
import { DonutChart } from "@/components/dashboard/DonutChart";
import { SalesChart } from "@/components/dashboard/SalesChart";
import { SegmentedBar } from "@/components/dashboard/SegmentedBar";
import { ChangeBadge, EmptyNote, MiniStat, Panel, PanelLink, SectionHead } from "@/components/today/panels";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { CatalogStats } from "@/hooks/use-catalog-stats";
import type { ApiMetric, ApiStatsDashboard } from "@/types/stats";

/**
 * Las secciones de «Cómo va el negocio». Todo lo que mostraba el Dashboard de
 * antes sigue aquí, ordenado por tema y con las cajas más compactas. Cada
 * sección recibe lo que necesita y se pinta sola: el periodo aplica a todo
 * menos al catálogo (viene del inventario) y al saldo de Enviatodo.
 */

function KpiTile({
  label,
  metric,
  money,
  hero,
}: {
  label: string;
  metric: ApiMetric;
  money?: boolean;
  hero?: boolean;
}) {
  return (
    <Card
      className={cn(
        "gap-0.5 px-3 py-2.5 md:px-4 md:py-3",
        hero && "border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-velvet-light/10"
      )}
    >
      <p className="text-[11px] leading-tight font-semibold text-muted-foreground md:text-xs">{label}</p>
      <div className="mt-auto flex flex-col gap-0.5 pt-0.5">
        <p className="text-lg leading-tight font-black tracking-tight tabular-nums md:text-2xl">
          {money ? formatCurrency(metric.value) : metric.value}
        </p>
        <p className="flex flex-wrap items-center gap-x-1 text-[11px] text-muted-foreground">
          <ChangeBadge changePct={metric.changePct} />
          {metric.changePct !== null && <span className="hidden md:inline">vs. periodo anterior</span>}
        </p>
      </div>
    </Card>
  );
}

const GRANULARITY_LABEL = { day: "día", week: "semana", month: "mes" } as const;

/**
 * Las tres cifras de ventas del periodo. «Hoy» las pinta justo debajo del
 * título (2026-12, a pedido de la clienta, como en el Dashboard de antes), en
 * teléfono también arriba de las pestañas.
 */
export function SalesKpis({ dashboard }: { dashboard: ApiStatsDashboard }) {
  return (
    <div className="grid grid-cols-3 gap-2 md:gap-3">
      <KpiTile label="Ingresos netos" metric={dashboard.summary.netRevenue} money hero />
      <KpiTile label="Órdenes pagadas" metric={dashboard.summary.orders} />
      <KpiTile label="Ticket promedio" metric={dashboard.summary.averageOrderValue} money />
    </div>
  );
}

/** La gráfica de ventas y las órdenes por estatus; las cifras van aparte, en `SalesKpis`. */
export function SalesSection({ dashboard }: { dashboard: ApiStatsDashboard }) {
  const withOrders = dashboard.ordersByStatus.filter((s) => s.orders > 0);
  return (
    <section className="flex flex-col gap-2.5 md:gap-3">
      <div className="grid grid-cols-1 gap-2.5 md:gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel
          title="Ventas"
          subtitle={`Ingresos y órdenes por ${GRANULARITY_LABEL[dashboard.sales.granularity]} (fecha de pago).`}
        >
          <SalesChart buckets={dashboard.sales.buckets} granularity={dashboard.sales.granularity} />
        </Panel>
        <Panel
          title="Órdenes por estatus"
          subtitle="Por fecha de creación."
          action={<PanelLink href="/ordenes?vista=all">Ver órdenes</PanelLink>}
        >
          {withOrders.length === 0 ? (
            <EmptyNote>Sin órdenes en este periodo.</EmptyNote>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {withOrders.map((s) => (
                <li key={s.status} className="flex items-center justify-between gap-2 text-[13px]">
                  <OrderStatusChip status={s.status} className="px-2.5 py-0.5 text-xs" />
                  <span className="text-muted-foreground tabular-nums">
                    {s.orders} · {formatCurrency(s.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs leading-snug text-muted-foreground">
            Las Estándar se quedan en “Enviada”: no son pendientes. “Entregada” la actualiza sola Estafeta.
          </p>
        </Panel>
      </div>
    </section>
  );
}

export function ProductsSection({
  dashboard,
  catalog,
  pendingReturns,
}: {
  dashboard: ApiStatsDashboard | null;
  catalog: CatalogStats | null;
  pendingReturns: number | null;
}) {
  const topProducts = dashboard?.topProducts.slice(0, 6) ?? [];
  const best = Math.max(1, ...topProducts.map((p) => p.units));
  const categoryTotal = dashboard?.byCategory.reduce((sum, c) => sum + c.revenue, 0) ?? 0;

  return (
    <section className="flex flex-col gap-2.5 md:gap-3">
      <SectionHead title="Productos" subtitle="Qué se vende y cómo está el catálogo." />
      {dashboard && (
        <div className="grid grid-cols-1 gap-2.5 md:gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel
            title="Productos más vendidos"
            subtitle={`${dashboard.summary.unitsSold.value} unidades vendidas en el periodo.`}
            action={<PanelLink href="/productos">Ver productos</PanelLink>}
          >
            {topProducts.length === 0 ? (
              <EmptyNote>Sin ventas en este periodo.</EmptyNote>
            ) : (
              <ol className="flex flex-col divide-y divide-border">
                {topProducts.map((p, i) => (
                  <li key={p.productId ?? p.sku ?? p.name} className="flex flex-col gap-1 py-1.5 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="min-w-0 truncate">
                        <span className="mr-1.5 text-xs font-bold text-muted-foreground">{i + 1}</span>
                        <span className="font-bold">{p.name}</span>
                        {p.sku && <span className="ml-1.5 text-xs text-muted-foreground">{p.sku}</span>}
                      </span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {p.units} u · {formatCurrency(p.revenue)}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.round((p.units / best) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
          <Panel title="Por categoría" subtitle="Participación en ingresos.">
            <DonutChart
              segments={dashboard.byCategory.map((c) => ({ label: c.name, value: c.revenue }))}
              centerValue={formatCurrency(categoryTotal)}
              centerLabel="Ingresos"
              formatValue={(v) => formatCurrency(v)}
            />
          </Panel>
        </div>
      )}

      <Panel title="Tu catálogo ahora mismo" subtitle="Viene del inventario; no depende del periodo.">
        <div className="grid grid-cols-3 gap-2 md:grid-cols-5">
          <MiniStat label="Productos" value={catalog?.totalProducts ?? "—"} />
          <MiniStat label="Activos" value={catalog?.activeProducts ?? "—"} />
          <MiniStat
            label="Sin stock"
            value={catalog?.outOfStock ?? "—"}
            tone={catalog && catalog.outOfStock > 0 ? "alert" : "neutral"}
          />
          <MiniStat label="Categorías" value={catalog?.categories ?? "—"} />
          <MiniStat
            label="Devoluciones"
            value={pendingReturns ?? "—"}
            href="/devoluciones"
            tone={pendingReturns ? "alert" : "neutral"}
          />
        </div>
      </Panel>
    </section>
  );
}

export function PeopleSection({ dashboard }: { dashboard: ApiStatsDashboard }) {
  const topStates = useMemo(() => dashboard.byState.slice(0, 6), [dashboard.byState]);
  const totalStateRevenue = useMemo(
    () => dashboard.byState.reduce((sum, s) => sum + s.revenue, 0),
    [dashboard.byState]
  );
  const { customers, payments, coupons } = dashboard;

  return (
    <section className="flex flex-col gap-2.5 md:gap-3">
      <SectionHead title="Clientes y pagos" subtitle="Quién compra, desde dónde y cómo paga." />
      <div className="grid grid-cols-1 gap-2.5 md:gap-3 lg:grid-cols-2">
        <Panel title="Por estado de la República" subtitle={`Top ${topStates.length} por ingresos.`}>
          {topStates.length === 0 ? (
            <EmptyNote>Sin datos en este periodo.</EmptyNote>
          ) : (
            <ul className="flex flex-col gap-2">
              {topStates.map((s) => {
                const pct = totalStateRevenue ? (s.revenue / totalStateRevenue) * 100 : 0;
                return (
                  <li key={s.code} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span>{s.name}</span>
                      <span className="text-muted-foreground tabular-nums">{Math.round(pct)}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Clientes" subtitle={`${customers.uniqueCustomers} únicos en el periodo.`}>
          {customers.orders === 0 ? (
            <EmptyNote>Sin clientes en este periodo.</EmptyNote>
          ) : (
            <div className="flex flex-col gap-3">
              <div>
                <p className="mb-1.5 text-xs font-bold text-muted-foreground">Invitados vs. registrados</p>
                <SegmentedBar
                  segments={[
                    { label: "Invitados", value: customers.guestOrders },
                    { label: "Registrados", value: customers.userOrders },
                  ]}
                />
              </div>
              <div>
                <p className="mb-1.5 text-xs font-bold text-muted-foreground">Nuevos vs. recurrentes</p>
                <SegmentedBar
                  segments={[
                    { label: "Nuevos", value: customers.newCustomers },
                    { label: "Recurrentes", value: customers.recurringCustomers },
                  ]}
                />
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Pagos por método" subtitle="Por fecha de pago.">
          {payments.byMethod.length > 0 ? (
            <SegmentedBar
              segments={payments.byMethod.map((m) => ({
                label: m.label,
                value: m.amount,
                sublabel: `${m.orders} orden${m.orders === 1 ? "" : "es"}`,
              }))}
              formatValue={(v) => formatCurrency(v)}
              className="w-full"
            />
          ) : (
            <EmptyNote>Sin pagos en este periodo.</EmptyNote>
          )}
        </Panel>

        {coupons.ordersWithCoupon > 0 && (
          <Panel
            title="Cupones"
            subtitle={`${formatCurrency(coupons.discountTotal)} descontado · ${
              coupons.usageRate !== null ? `${Math.round(coupons.usageRate * 100)}% de las órdenes pagadas` : "—"
            }`}
            action={<PanelLink href="/promociones">Ver promociones</PanelLink>}
          >
            <ul className="flex flex-col gap-1.5">
              {coupons.top.map((c) => (
                <li key={c.code} className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-bold">{c.code}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {c.uses} uso{c.uses === 1 ? "" : "s"} · -{formatCurrency(c.discounted)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </section>
  );
}

export function ShippingSection({ dashboard }: { dashboard: ApiStatsDashboard }) {
  const { shipping, refunds, enviatodo } = dashboard;
  return (
    <section className="flex flex-col gap-2.5 md:gap-3">
      <SectionHead title="Envíos y devoluciones" subtitle="Lo que cuesta enviar y lo que se regresa." />
      <div className="grid grid-cols-1 gap-2.5 md:gap-3 lg:grid-cols-2">
        <Panel
          title="Envíos"
          subtitle="Por fecha de creación de la orden."
          action={<PanelLink href="/envios-automatizados">Envíos y guías</PanelLink>}
          className="lg:col-span-2"
        >
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <MiniStat label="Con guía" value={shipping.withGuide} />
            <MiniStat label="Sin guía" value={shipping.withoutGuide} />
            <MiniStat label="Cobrado (con guía)" value={formatCurrency(shipping.chargedWithGuide)} />
            <MiniStat label="Costo (Estafeta)" value={formatCurrency(shipping.cost)} />
            <MiniStat label="Margen" value={formatCurrency(shipping.margin)} />
          </div>
          <p className="text-xs leading-snug text-muted-foreground">
            Margen = lo cobrado en órdenes con guía automática (Estafeta) menos su costo real. No incluye el envío
            Estándar (Correos de México), cuyo costo no se rastrea por esta vía.
          </p>
        </Panel>

        <Panel
          title="Métodos de envío"
          subtitle="Por número de órdenes."
          action={<PanelLink href="/envios-automatizados">Ver métodos</PanelLink>}
        >
          {shipping.byMethod.length > 0 ? (
            <SegmentedBar
              segments={shipping.byMethod.map((m) => ({ label: m.method, value: m.orders }))}
              className="w-full"
            />
          ) : (
            <EmptyNote>Sin datos en este periodo.</EmptyNote>
          )}
        </Panel>

        <Panel
          title="Saldo Enviatodo"
          subtitle="Cuenta para generar guías de Estafeta."
          action={<PanelLink href="/envios-automatizados">Ver guías</PanelLink>}
        >
          {enviatodo.available ? (
            <div>
              <p className="text-2xl font-black tracking-tight tabular-nums">
                {formatCurrency(enviatodo.balance ?? 0, enviatodo.currency)}
              </p>
              <p className="text-xs text-muted-foreground">Saldo de este momento.</p>
            </div>
          ) : (
            <EmptyNote>No se pudo consultar el saldo: Enviatodo no respondió.</EmptyNote>
          )}
        </Panel>

        <Panel
          title="Reembolsos"
          subtitle="Por la fecha en que ocurrió el reembolso."
          action={<PanelLink href="/ordenes?vista=off">Ver órdenes</PanelLink>}
          className="lg:col-span-2"
        >
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <MiniStat
              label="Total reembolsado"
              value={formatCurrency(refunds.totalRefunded.value)}
              tone="alert"
              extra={<ChangeBadge changePct={refunds.totalRefunded.changePct} />}
            />
            <MiniStat
              label="Órdenes reembolsadas"
              value={refunds.ordersRefunded.value}
              extra={<ChangeBadge changePct={refunds.ordersRefunded.changePct} />}
            />
            {refunds.byStatus.map((s) => (
              <MiniStat key={s.status} label={s.label} value={`${s.orders} · ${formatCurrency(s.amount)}`} />
            ))}
          </div>
        </Panel>
      </div>
    </section>
  );
}
