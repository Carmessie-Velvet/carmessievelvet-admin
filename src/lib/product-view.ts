import { productionLinesFor } from "@/lib/production";
import { isInProduction } from "@/lib/lead-time";
import type { ChipTone } from "@/components/ui/status-chip";
import type { ApiOrder } from "@/types/orders";
import type { ApiProduct, ApiProductVariant } from "@/types/catalog";

/**
 * Cómo se lee un producto en la lista del panel (rediseño 2026-12): su estado
 * (activo, agotado, con tallas agotadas, inactivo), sus tallas, y cuánto se
 * vendió y cuánto falta por coser. Todo sale de lo que ya trae el catálogo y la
 * lista de órdenes.
 */

/** Las variantes de un producto sea prenda sola (`variants`) o set (las de cada prenda). */
export function allVariants(product: ApiProduct): ApiProductVariant[] {
  return product.category.type === "SET"
    ? product.components.flatMap((c) => c.variants)
    : product.variants;
}

/** Agotado por completo: toda talla (de toda prenda, en un set) está marcada como agotada. */
export function isFullySoldOut(product: ApiProduct): boolean {
  if (product.category.type === "SET") {
    return (
      product.components.length > 0 &&
      product.components.every((c) => c.variants.length > 0 && c.variants.every((v) => v.soldOut))
    );
  }
  return product.variants.length > 0 && product.variants.every((v) => v.soldOut);
}

/** Sin nada que vender: agotado a mano, o con inventario real en cero. */
export function hasNoStock(product: ApiProduct): boolean {
  return isFullySoldOut(product) || (!product.madeToOrder && product.totalStock === 0);
}

/** Alguna talla agotada (aunque no todas). */
export function hasSoldOutSizes(product: ApiProduct): boolean {
  return allVariants(product).some((v) => v.soldOut);
}

/**
 * Colores distintos que ofrece el producto — de las variantes propias o de las
 * de cada prenda, con el color por defecto como respaldo si ninguna trae el suyo
 * (mismo criterio que `resolveVariantColor()` en la API).
 */
export function productColors(product: ApiProduct): string[] {
  const fromVariants = [...new Set(allVariants(product).map((v) => v.color).filter((c): c is string => Boolean(c)))];
  if (fromVariants.length) return fromVariants;
  return product.color ? [product.color] : [];
}

export type ProductState = "inactive" | "soldOut" | "someSoldOut" | "active";

export function productState(product: ApiProduct): ProductState {
  if (!product.active) return "inactive";
  if (hasNoStock(product)) return "soldOut";
  if (hasSoldOutSizes(product)) return "someSoldOut";
  return "active";
}

export const PRODUCT_STATE: Record<ProductState, { label: string; tone: ChipTone }> = {
  inactive: { label: "Inactivo", tone: "neutral" },
  soldOut: { label: "Agotado", tone: "red" },
  someSoldOut: { label: "Activo · tallas agotadas", tone: "amber" },
  active: { label: "Activo", tone: "green" },
};

const SIZE_ORDER = ["XS", "S", "M", "L", "XL"];

function sizeRank(size: string): number {
  const i = SIZE_ORDER.indexOf(size);
  return i === -1 ? SIZE_ORDER.length : i;
}

/** Una talla (y color) que se puede agotar o volver a habilitar. */
export interface SizeOption {
  key: string;
  size: string;
  color: string | null;
  soldOut: boolean;
}

/** Las tallas de una prenda (o del producto, si es prenda sola) para el panel «Agotar talla». */
export interface SizeGroup {
  /** Nombre de la prenda («Top»); vacío en una prenda sola. */
  name: string;
  /** Solo en un set: a qué prenda pertenecen. */
  componentId: string | null;
  options: SizeOption[];
}

function toOptions(prefix: string, variants: ApiProductVariant[]): SizeOption[] {
  return [...variants]
    .sort((a, b) => sizeRank(a.size) - sizeRank(b.size) || (a.color ?? "").localeCompare(b.color ?? "", "es"))
    .map((v) => ({
      key: `${prefix}|${v.size}|${v.color ?? ""}`,
      size: v.size,
      color: v.color ?? null,
      soldOut: v.soldOut,
    }));
}

export function sizeGroups(product: ApiProduct): SizeGroup[] {
  if (product.category.type === "SET") {
    return [...product.components]
      .sort((a, b) => a.position - b.position)
      .map((c) => ({ name: c.name, componentId: c.id, options: toOptions(c.id, c.variants) }));
  }
  return [{ name: "", componentId: null, options: toOptions("p", product.variants) }];
}

/** "XS · S · M · L" — las tallas que ofrece, o «Set de 2 prendas». */
export function productSizesLabel(product: ApiProduct): string {
  if (product.category.type === "SET") {
    const n = product.components.length;
    return `Set de ${n} ${n === 1 ? "prenda" : "prendas"}`;
  }
  const sizes = [...new Set(product.variants.map((v) => v.size))].sort((a, b) => sizeRank(a) - sizeRank(b));
  return sizes.join(" · ") || "Sin tallas";
}

/** Una línea con todo lo que hay que saber de existencias: tallas, si es sobre pedido o cuánto hay, y color. */
export function productMeta(product: ApiProduct): string {
  const stock = product.madeToOrder ? "sobre pedido" : `${product.totalStock ?? 0} en stock`;
  const colors = productColors(product).join(", ");
  return [productSizesLabel(product), stock, colors].filter(Boolean).join(" · ");
}

export interface ProductSales {
  /** Piezas vendidas en los últimos 30 días (órdenes pagadas que no se cancelaron ni reembolsaron). */
  sold30: number;
  /** Piezas de órdenes pagadas que todavía hay que coser. */
  toSew: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SOLD_STATUSES = ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"];

/** Ventas y piezas por coser de cada producto, a partir de la lista de órdenes. */
export function buildProductSales(orders: ApiOrder[], now: Date): Map<string, ProductSales> {
  const since = now.getTime() - 30 * DAY_MS;
  const sales = new Map<string, ProductSales>();
  const entry = (id: string) => {
    let s = sales.get(id);
    if (!s) {
      s = { sold30: 0, toSew: 0 };
      sales.set(id, s);
    }
    return s;
  };
  for (const order of orders) {
    const paidAt = new Date(order.paidAt ?? order.createdAt).getTime();
    const counts = SOLD_STATUSES.includes(order.status) && paidAt >= since;
    const sewing = isInProduction(order);
    if (!counts && !sewing) continue;
    for (const item of order.items) {
      // Una línea de un producto que ya no existe no se puede atribuir a ninguna tarjeta.
      if (!item.productId) continue;
      if (counts) entry(item.productId).sold30 += item.quantity;
      if (sewing) entry(item.productId).toSew += productionLinesFor(item).reduce((sum, l) => sum + l.quantity, 0);
    }
  }
  return sales;
}
