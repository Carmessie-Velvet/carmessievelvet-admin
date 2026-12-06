import { dueInfo, isInProduction } from "@/lib/lead-time";
import { isExpress, itemVariantLabel } from "@/lib/order-view";
import { buildProductionGrid, matchesProductionTab, type ProductionTab } from "@/lib/production";
import type { ApiOrder } from "@/types/orders";

/**
 * «Hoy» (rediseño 2026-12): lo que toca atender ahora, calculado con las
 * órdenes que ya trae el panel — sin pedirle nada nuevo a la API.
 */

/** Hasta cuántos días faltan para que una orden cuente como «por vencer». */
const DUE_SOON_DAYS = 3;

export interface PendingCounts {
  /** Express pagadas a las que todavía no se les genera la guía. */
  expressNoGuide: number;
  /** Estándar pagadas que nadie ha empezado a preparar. */
  standardToStart: number;
  /** Estándar en proceso: ya están listas para mandarse. */
  standardToSend: number;
  /** Sin terminar y vencidas o a {@link DUE_SOON_DAYS} días de vencer (incluye las atrasadas). */
  dueSoon: number;
  /** De esas, las que ya pasaron su fecha. */
  late: number;
}

export function buildPendingCounts(orders: ApiOrder[], now: Date): PendingCounts {
  const counts: PendingCounts = { expressNoGuide: 0, standardToStart: 0, standardToSend: 0, dueSoon: 0, late: 0 };
  for (const order of orders) {
    if (isExpress(order)) {
      // Generar la guía pasa la orden a «En proceso»: una Express pagada es una sin guía.
      if (order.status === "PAID" && !order.shipment) counts.expressNoGuide += 1;
    } else if (order.status === "PAID") {
      counts.standardToStart += 1;
    } else if (order.status === "PROCESSING") {
      counts.standardToSend += 1;
    }

    if (!isInProduction(order)) continue;
    const due = dueInfo(order, now);
    if (!due) continue;
    if (due.days < 0) counts.late += 1;
    if (due.days <= DUE_SOON_DAYS) counts.dueSoon += 1;
  }
  return counts;
}

export type WeekKey = Exclude<ProductionTab, "all">;

export const WEEK_COLUMNS: { key: WeekKey; label: string }[] = [
  { key: "late", label: "Atrasado" },
  { key: "thisWeek", label: "Esta semana" },
  { key: "nextWeek", label: "Próxima semana" },
  { key: "later", label: "Más adelante" },
];

export interface WeekRow {
  key: string;
  /** Nombre del producto. */
  title: string;
  /** "Talla S · 2 piezas", "Top M · Pantalón S · 1 set". */
  meta: string;
  orders: { id: string; number: string }[];
  pieces: number;
  /** La fecha más próxima de las órdenes de esta fila — para ordenar. */
  firstDue: Date | null;
  /** "sáb 5" o "lun 7 a vie 11"; en las atrasadas, cuánto llevan de atraso. */
  dueLabel: string;
  late: boolean;
}

export interface WeekColumn {
  key: WeekKey;
  label: string;
  /** Piezas a coser (cada prenda de un set cuenta como una). */
  pieces: number;
  orderCount: number;
  rows: WeekRow[];
}

/** "sáb 5", o "sáb 5 dic" cuando la fecha puede caer en otro mes. */
function shortDay(date: Date, withMonth: boolean): string {
  return date
    .toLocaleDateString("es-MX", withMonth ? { weekday: "short", day: "numeric", month: "short" } : { weekday: "short", day: "numeric" })
    .replace(/[.,]/g, "");
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Las cuatro columnas de «Producción por fecha de entrega», con lo que hay que coser en cada una. */
export function buildWeekColumns(orders: ApiOrder[], now: Date): WeekColumn[] {
  return WEEK_COLUMNS.map(({ key, label }) => {
    const inColumn = orders.filter((o) => matchesProductionTab(o, key, now));
    const grid = buildProductionGrid(inColumn, now);

    // Una fila por prenda y talla (o por set y combinación de tallas), con las órdenes que la piden.
    const byRow = new Map<string, WeekRow & { dues: Date[]; lateDays: number }>();
    for (const order of inColumn) {
      const due = dueInfo(order, now);
      for (const item of order.items) {
        const isSet = Boolean(item.selections && item.selections.length > 0);
        const variant = itemVariantLabel(item);
        const rowKey = `${item.productSku ?? item.productName}|${variant}`;
        let row = byRow.get(rowKey);
        if (!row) {
          row = {
            key: rowKey,
            title: item.productName,
            meta: "",
            orders: [],
            pieces: 0,
            firstDue: null,
            dueLabel: "",
            late: false,
            dues: [],
            lateDays: 0,
          };
          byRow.set(rowKey, row);
        }
        row.pieces += item.quantity;
        if (!row.orders.some((o) => o.id === order.id)) {
          row.orders.push({ id: order.id, number: order.orderNumber });
        }
        if (due) {
          row.dues.push(due.date);
          if (due.days < 0) row.lateDays = Math.max(row.lateDays, -due.days);
        }
        row.meta = `${isSet ? variant : `Talla ${variant}`} · ${
          isSet ? plural(row.pieces, "set", "sets") : plural(row.pieces, "pieza", "piezas")
        }`;
      }
    }

    // «Más adelante» cruza de mes con facilidad: ahí la fecha lleva su mes.
    const withMonth = key === "later";
    const rows: WeekRow[] = [...byRow.values()].map((row) => {
      const sorted = [...row.dues].sort((a, b) => a.getTime() - b.getTime());
      const first = sorted[0] ?? null;
      const last = sorted[sorted.length - 1] ?? null;
      const late = row.lateDays > 0;
      const dueLabel = late
        ? `Atrasada ${plural(row.lateDays, "día", "días")}`
        : first && last
          ? first.toDateString() === last.toDateString()
            ? shortDay(first, withMonth)
            : `${shortDay(first, withMonth)} a ${shortDay(last, withMonth)}`
          : "";
      return {
        key: row.key,
        title: row.title,
        meta: row.meta,
        orders: row.orders,
        pieces: row.pieces,
        firstDue: first,
        dueLabel,
        late,
      };
    });
    rows.sort(
      (a, b) =>
        (a.firstDue?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.firstDue?.getTime() ?? Number.MAX_SAFE_INTEGER) ||
        b.pieces - a.pieces ||
        a.title.localeCompare(b.title, "es")
    );

    return { key, label, pieces: grid.grandTotal, orderCount: inColumn.length, rows };
  });
}
