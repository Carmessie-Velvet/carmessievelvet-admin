import { formatCurrency } from "@/lib/format-currency";
import { formatDay, formatWhen } from "@/lib/format-date";
import type { ChipTone } from "@/components/ui/status-chip";
import type { ApiCoupon } from "@/types/coupons";
import type { ApiProductDiscount } from "@/types/discounts";

/**
 * Cómo se cuentan los cupones y los descuentos en la pantalla de
 * Promociones: la etiqueta de estado, el valor grande de cada fila, la línea
 * de «cuánto se ha usado y hasta cuándo» y el resumen de lo que ve ahora la
 * clienta. Todo en español llano, sin tecnicismos.
 */

export interface PromoStatus {
  label: string;
  tone: ChipTone;
}

interface Windowed {
  enabled: boolean;
  isCurrentlyValid: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
}

/** La API manda `null` en las fechas que no se pusieron: se tratan igual que «sin fecha». */
function at(iso?: string | null): Date | null {
  return iso ? new Date(iso) : null;
}

export function promoStatus(p: Windowed, now: Date, exhausted = false): PromoStatus {
  if (!p.enabled) return { label: "Deshabilitado", tone: "neutral" };
  if (p.isCurrentlyValid) return { label: "Vigente", tone: "green" };
  const ends = at(p.endsAt);
  if (ends && ends < now) return { label: "Terminó", tone: "neutral" };
  if (exhausted) return { label: "Agotado", tone: "amber" };
  return { label: "Programado", tone: "blue" };
}

const number = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

export function percentLabel(value: number): string {
  return `${number.format(value)}%`;
}

export function couponValueLabel(coupon: ApiCoupon): string {
  return coupon.discountType === "PERCENTAGE" ? percentLabel(coupon.discountValue) : formatCurrency(coupon.discountValue);
}

export function isCouponExhausted(coupon: ApiCoupon): boolean {
  return coupon.maxUses != null && coupon.usedCount >= coupon.maxUses;
}

/** «38 usos · sin límite», «12 de 50 usos», «0 de 100 usos · empieza el 15 ene». */
export function couponMeta(coupon: ApiCoupon, now: Date): string {
  const parts = [
    coupon.maxUses != null
      ? `${coupon.usedCount} de ${coupon.maxUses} usos`
      : `${coupon.usedCount} ${coupon.usedCount === 1 ? "uso" : "usos"} · sin límite`,
  ];
  const starts = at(coupon.startsAt);
  const ends = at(coupon.endsAt);
  if (starts && starts > now) parts.push(`empieza el ${formatDay(coupon.startsAt!)}`);
  if (ends) parts.push(ends < now ? `terminó el ${formatDay(coupon.endsAt!)}` : `hasta el ${formatDay(coupon.endsAt!)}`);
  return parts.join(" · ");
}

export function discountName(discount: ApiProductDiscount): string {
  return discount.name?.trim() || "Sin nombre";
}

/** Como se nombra un descuento en una frase: su nombre o, si no tiene, el producto (o «3 productos»). */
export function discountLabel(discount: ApiProductDiscount): string {
  const name = discount.name?.trim();
  if (name) return name;
  const { products } = discount;
  return products.length === 1 ? products[0].name : `${products.length} productos`;
}

/** «3 productos · Termina el 15 dic, 11:59 p.m.», «Sin fecha de fin», «Terminó el 16 nov, 12:00 p.m.». */
export function discountMeta(discount: ApiProductDiscount, now: Date): string {
  const count = discount.products.length;
  const products = `${count} ${count === 1 ? "producto" : "productos"}`;
  const starts = at(discount.startsAt);
  const ends = at(discount.endsAt);
  const parts = [products];
  if (starts && starts > now) parts.push(`empieza el ${formatWhen(discount.startsAt!)}`);
  if (!ends) parts.push("Sin fecha de fin");
  else parts.push(ends < now ? `Terminó el ${formatWhen(discount.endsAt!)}` : `Termina el ${formatWhen(discount.endsAt!)}`);
  return parts.join(" · ");
}

/** «a», «a y b», «a, b y c»; si son más de tres, las tres primeras y «N más». */
function joinList(items: string[], word: "y" | "o"): string {
  const shown = items.length > 3 ? [...items.slice(0, 3), `${items.length - 3} más`] : items;
  if (shown.length <= 1) return shown[0] ?? "";
  return `${shown.slice(0, -1).join(", ")} ${word} ${shown[shown.length - 1]}`;
}

/** Lo que podría hacer la compradora ahora mismo con un código. */
export function liveCouponsLine(coupons: ApiCoupon[]): string {
  const live = coupons.filter((c) => c.isCurrentlyValid);
  if (live.length === 0) return "no hay ningún cupón vigente: nadie puede usar un código al pagar.";
  return `puede usar ${joinList(
    live.map((c) => `${c.code} (${couponValueLabel(c)})`),
    "o"
  )} al pagar.`;
}

/** Qué productos ya salen rebajados en la tienda. */
export function liveDiscountsLine(discounts: ApiProductDiscount[]): string {
  const live = discounts.filter((d) => d.isCurrentlyValid);
  if (live.length === 0) return "ningún producto tiene descuento ahora.";
  const items = live.map((d) => `${discountLabel(d)} (${percentLabel(d.percentage)})`);
  return `${joinList(items, "y")} ${items.length === 1 ? "sale" : "salen"} con el precio ya rebajado.`;
}

/** De un ISO a `YYYY-MM-DD` en hora local, para un `<input type="date">`. */
export function toDateInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** De un ISO a `YYYY-MM-DDTHH:mm` en hora local, para un `<input type="datetime-local">`. */
export function toDateTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${toDateInput(iso)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Un día (`YYYY-MM-DD`, hora local) a ISO: el principio del día para «desde», el final para «hasta». */
export function dayToIso(day: string, edge: "start" | "end"): string {
  const [y, m, d] = day.split("-").map(Number);
  return (edge === "start" ? new Date(y, m - 1, d, 0, 0, 0) : new Date(y, m - 1, d, 23, 59, 59)).toISOString();
}
