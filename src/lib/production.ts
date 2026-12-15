import { dueInfo, isInProduction, matchesDueFilter, startOfWeek, type DueInfo } from "@/lib/lead-time";
import type { ApiOrder, OrderItem, OrderStatus } from "@/types/orders";

/**
 * Producción (rediseño 2026-12): qué hay que coser, agrupado por prenda y
 * talla y por la fecha que se le prometió a cada clienta. Solo cuentan las
 * órdenes que siguen en elaboración: pagadas o en proceso y, de los apartados,
 * los que ya tienen el anticipo aprobado y la pieza sin terminar
 * (`isInProduction`, en `lib/lead-time.ts`).
 */

export type ProductionTab = "all" | "late" | "thisWeek" | "nextWeek" | "later";

export const PRODUCTION_TABS: { key: ProductionTab; label: string }[] = [
  { key: "all", label: "Todo lo pendiente" },
  { key: "late", label: "Atrasadas" },
  { key: "thisWeek", label: "Esta semana" },
  { key: "nextWeek", label: "Próxima semana" },
  { key: "later", label: "Más adelante" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** ¿La orden está pendiente de coser y cae en esta vista de fechas? */
export function matchesProductionTab(order: ApiOrder, tab: ProductionTab, now: Date): boolean {
  if (!isInProduction(order)) return false;
  switch (tab) {
    case "all":
      return true;
    case "late":
    case "thisWeek":
    case "nextWeek":
      return matchesDueFilter(order, tab, now);
    case "later": {
      const info = dueInfo(order, now);
      const afterNext = new Date(startOfWeek(now).getTime() + 14 * DAY_MS);
      return info !== null && info.date >= afterNext;
    }
  }
}

/**
 * Rango de fechas **en que se hicieron los pedidos** (`createdAt`), para ver qué
 * hay que coser de los pedidos de esos días. Cada extremo es un `YYYY-MM-DD`
 * local, o `""` si ese lado queda abierto. Los dos días cuentan (inclusivos).
 */
export interface OrderedRange {
  from: string;
  to: string;
}

export const NO_ORDERED_RANGE: OrderedRange = { from: "", to: "" };

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Un `YYYY-MM-DD` válido o `""` — para leer el rango de un enlace sin fiarse de lo que traiga. */
export function cleanDay(value: string | null | undefined): string {
  return value && DAY_PATTERN.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";
}

export function hasOrderedRange(range: OrderedRange): boolean {
  return range.from !== "" || range.to !== "";
}

function dayKey(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** ¿El pedido se hizo dentro del rango? Sin rango, todos entran. */
export function matchesOrderedRange(order: Pick<ApiOrder, "createdAt">, range: OrderedRange): boolean {
  if (!hasOrderedRange(range)) return true;
  const day = dayKey(new Date(order.createdAt));
  if (range.from && day < range.from) return false;
  if (range.to && day > range.to) return false;
  return true;
}

function shortDay(value: string, now: Date): string {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    ...(y !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

/** «del 5 dic al 20 dic», «desde el 5 dic», «hasta el 20 dic»; `null` sin rango. */
export function describeOrderedRange(range: OrderedRange, now: Date = new Date()): string | null {
  if (range.from && range.to) {
    return range.from === range.to
      ? `el ${shortDay(range.from, now)}`
      : `del ${shortDay(range.from, now)} al ${shortDay(range.to, now)}`;
  }
  if (range.from) return `desde el ${shortDay(range.from, now)}`;
  if (range.to) return `hasta el ${shortDay(range.to, now)}`;
  return null;
}

/** Una prenda a coser: una línea simple, o cada prenda de un set por separado. */
export interface ProductionLine {
  rowKey: string;
  /** Nombre del producto. */
  title: string;
  /** Prenda dentro de un set («Top», «Pantalón»); `null` en una prenda sola. */
  part: string | null;
  partOrder: number;
  color: string | null;
  size: string;
  quantity: number;
}

/**
 * Una línea de un set no tiene una sola talla: se expande a una prenda por
 * cada elección (comprar 2 sets son 2 de cada prenda). Una prenda sola es una
 * sola línea.
 */
export function productionLinesFor(item: OrderItem): ProductionLine[] {
  const base = item.productSku ?? item.productName;
  if (item.selections && item.selections.length > 0) {
    return item.selections.map((s) => ({
      rowKey: `${base}|${s.componentName}|${s.color ?? ""}`,
      title: item.productName,
      part: s.componentName,
      partOrder: s.position,
      color: s.color ?? null,
      size: s.size,
      quantity: item.quantity,
    }));
  }
  return [
    {
      rowKey: `${base}||${item.color ?? ""}`,
      title: item.productName,
      part: null,
      partOrder: 0,
      color: item.color ?? null,
      size: item.size ?? "—",
      quantity: item.quantity,
    },
  ];
}

export interface ProductionRow {
  key: string;
  title: string;
  part: string | null;
  partOrder: number;
  color: string | null;
  bySize: Record<string, number>;
  total: number;
}

/** De dónde sale una cantidad: la orden, quién la pidió y cuándo vence. */
export interface ProductionEntry {
  orderId: string;
  orderNumber: string;
  customer: string;
  status: OrderStatus;
  /** Es un apartado (pago por transferencia): tiene su propio «pieza lista» y no se envía hasta liquidar. */
  isTransfer: boolean;
  due: DueInfo | null;
  rowKey: string;
  size: string;
  quantity: number;
}

export interface ProductionGrid {
  sizes: string[];
  rows: ProductionRow[];
  /** Suma por talla. */
  totals: Record<string, number>;
  /** Piezas a coser en total. */
  grandTotal: number;
  entries: ProductionEntry[];
}

/** Las tallas del catálogo van siempre, en este orden; cualquier otra se agrega al final. */
const BASE_SIZES = ["XS", "S", "M", "L"];

export function buildProductionGrid(orders: ApiOrder[], now: Date): ProductionGrid {
  const rows = new Map<string, ProductionRow>();
  const entries: ProductionEntry[] = [];
  const extraSizes = new Set<string>();

  for (const order of orders) {
    const due = dueInfo(order, now);
    for (const item of order.items) {
      for (const line of productionLinesFor(item)) {
        if (!BASE_SIZES.includes(line.size)) extraSizes.add(line.size);
        entries.push({
          orderId: order.id,
          orderNumber: order.orderNumber,
          customer: order.shippingAddress?.fullName ?? order.customerName ?? "—",
          status: order.status,
          isTransfer: order.paymentMode === "TRANSFER",
          due,
          rowKey: line.rowKey,
          size: line.size,
          quantity: line.quantity,
        });
        let row = rows.get(line.rowKey);
        if (!row) {
          row = {
            key: line.rowKey,
            title: line.title,
            part: line.part,
            partOrder: line.partOrder,
            color: line.color,
            bySize: {},
            total: 0,
          };
          rows.set(line.rowKey, row);
        }
        row.bySize[line.size] = (row.bySize[line.size] ?? 0) + line.quantity;
        row.total += line.quantity;
      }
    }
  }

  const sizes = [...BASE_SIZES, ...[...extraSizes].sort()];
  const sortedRows = [...rows.values()].sort(
    (a, b) =>
      a.title.localeCompare(b.title, "es") ||
      a.partOrder - b.partOrder ||
      (a.color ?? "").localeCompare(b.color ?? "", "es")
  );
  const totals: Record<string, number> = {};
  for (const size of sizes) totals[size] = sortedRows.reduce((sum, r) => sum + (r.bySize[size] ?? 0), 0);

  return {
    sizes,
    rows: sortedRows,
    totals,
    grandTotal: sortedRows.reduce((sum, r) => sum + r.total, 0),
    entries,
  };
}

/** Lo que se eligió en la tabla: una celda, una fila, una talla o todo. */
export interface ProductionSelection {
  rowKey: string | null;
  size: string | null;
}

export function sameSelection(a: ProductionSelection | null, b: ProductionSelection | null): boolean {
  return (a?.rowKey ?? null) === (b?.rowKey ?? null) && (a?.size ?? null) === (b?.size ?? null);
}

export interface ProductionOrderRow {
  orderId: string;
  orderNumber: string;
  customer: string;
  status: OrderStatus;
  isTransfer: boolean;
  due: DueInfo | null;
  pieces: number;
}

/**
 * Las órdenes detrás de una selección (o todas, sin selección), con cuántas
 * piezas aporta cada una, de la que vence antes a la que vence después.
 */
export function ordersForSelection(
  grid: ProductionGrid,
  selection: ProductionSelection | null
): ProductionOrderRow[] {
  const byOrder = new Map<string, ProductionOrderRow>();
  for (const e of grid.entries) {
    if (selection?.rowKey && e.rowKey !== selection.rowKey) continue;
    if (selection?.size && e.size !== selection.size) continue;
    const existing = byOrder.get(e.orderId);
    if (existing) existing.pieces += e.quantity;
    else
      byOrder.set(e.orderId, {
        orderId: e.orderId,
        orderNumber: e.orderNumber,
        customer: e.customer,
        status: e.status,
        isTransfer: e.isTransfer,
        due: e.due,
        pieces: e.quantity,
      });
  }
  return [...byOrder.values()].sort(
    (a, b) =>
      (a.due?.date.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.due?.date.getTime() ?? Number.MAX_SAFE_INTEGER) ||
      a.orderNumber.localeCompare(b.orderNumber)
  );
}

/** Una descripción corta de la selección, para el título del panel. */
export function describeSelection(grid: ProductionGrid, selection: ProductionSelection | null): string {
  if (!selection || (!selection.rowKey && !selection.size)) return "Todo lo de esta vista";
  const row = selection.rowKey ? grid.rows.find((r) => r.key === selection.rowKey) : undefined;
  const parts: string[] = [];
  if (row) parts.push(rowLabel(row));
  if (selection.size) parts.push(`talla ${selection.size}`);
  return parts.join(" · ");
}

export function rowLabel(row: Pick<ProductionRow, "title" | "part" | "color">): string {
  return [row.title, row.part, row.color].filter(Boolean).join(" · ");
}

/** Las prendas de una orden en texto, para la hoja de taller. */
export function describeOrderLines(order: ApiOrder): string[] {
  return order.items.flatMap((item) =>
    productionLinesFor(item).map(
      (l) =>
        `${[l.title, l.part].filter(Boolean).join(" — ")} ${l.size}${l.color ? ` (${l.color})` : ""}${l.quantity > 1 ? ` ×${l.quantity}` : ""}`
    )
  );
}
