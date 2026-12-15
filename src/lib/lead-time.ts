import type { ApiOrder, OrderStatus } from "@/types/orders";

/**
 * Fecha prometida de una orden (rediseño 2026-12). La API no la guarda: se
 * calcula como la fecha de pago + el plazo máximo que promete la tienda.
 *
 * El plazo es el **tope** de lo que dice el sitio ("3 a 4 semanas" → 4;
 * "5 a 6 semanas" en el Buen Fin → 6). Es la tercera copia de esa tabla
 * (`carmessievelvet-web/src/lib/lead-time.ts` y
 * `carmessievelvet-api/src/config/lead-time.config.ts` son las otras dos):
 * **si cambian las fechas de una campaña, hay que cambiarlas en las tres.**
 *
 * `from` es inclusivo y `until` exclusivo, con el horario de la Ciudad de
 * México (`-06:00`, sin horario de verano desde 2022) para que el límite sea
 * el mismo en cualquier zona horaria. Se compara con la fecha en que se hizo
 * el pedido — el plazo con el que se vendió, no el de hoy.
 */
const LEAD_TIME_WINDOWS: { weeks: number; from: string; until: string }[] = [
  // Buen Fin 2026: del jueves 12 al lunes 16 de noviembre, ambos incluidos.
  { weeks: 6, from: "2026-11-12T00:00:00-06:00", until: "2026-11-17T00:00:00-06:00" },
];

const STANDARD_LEAD_WEEKS = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Semanas máximas que se le prometieron a una orden hecha en `at`. */
export function leadWeeksFor(at: string | Date): number {
  const time = new Date(at).getTime();
  const window = LEAD_TIME_WINDOWS.find(
    (w) => time >= Date.parse(w.from) && time < Date.parse(w.until)
  );
  return window?.weeks ?? STANDARD_LEAD_WEEKS;
}

/** Estatus de un pedido normal (Stripe) en los que todavía está por elaborarse y la fecha prometida importa. */
const IN_PRODUCTION: OrderStatus[] = ["PAID", "PROCESSING"];

/**
 * ¿Hay que coserla todavía? — lo que decide qué entra a Producción, a «Por vencer
 * o atrasados» de Hoy y a la fecha prometida.
 *
 * Un **apartado** (transferencia) es distinto: se cose desde que el anticipo se
 * aprueba (`RESERVED`) hasta que se marca terminado (`READY`, ahí se le pide la
 * liquidación). Cuando la clienta ya liquidó (`PAID` y lo que sigue) la pieza
 * está hecha y solo falta enviarla — meterla otra vez a Producción la contaría
 * dos veces y la marcaría «atrasada» por una pieza que ya salió del taller.
 */
export function isInProduction(order: Pick<ApiOrder, "status" | "paymentMode">): boolean {
  if (order.paymentMode === "TRANSFER") return order.status === "RESERVED";
  return IN_PRODUCTION.includes(order.status);
}

/** Fecha prometida: pago + semanas del plazo. `null` si la orden nunca se pagó. */
export function promisedDate(order: Pick<ApiOrder, "paidAt" | "createdAt" | "status">): Date | null {
  if (order.status === "PENDING" || order.status === "CANCELLED") return null;
  const paid = new Date(order.paidAt ?? order.createdAt);
  return new Date(paid.getTime() + leadWeeksFor(order.createdAt) * 7 * DAY_MS);
}

function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** Días de calendario entre hoy y `date` (negativo si ya pasó). */
function calendarDaysUntil(date: Date, now: Date): number {
  return Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / DAY_MS);
}

export type DueTone = "late" | "soon" | "ok";

export interface DueInfo {
  date: Date;
  /** Días que faltan (negativo = atrasada). */
  days: number;
  tone: DueTone;
  /** "Atrasada 1 día", "Vence hoy", "Quedan 3 días". */
  label: string;
  /** "sábado 5 de diciembre". */
  dateLabel: string;
}

/**
 * Cuánto falta (o cuánto se atrasó) una orden que sigue en elaboración.
 * `null` para cualquier otra: ya salió, se canceló o no se ha pagado.
 */
export function dueInfo(
  order: Pick<ApiOrder, "paidAt" | "createdAt" | "status" | "paymentMode">,
  now: Date = new Date()
): DueInfo | null {
  if (!isInProduction(order)) return null;
  const date = promisedDate(order);
  if (!date) return null;

  const days = calendarDaysUntil(date, now);
  const tone: DueTone = days < 0 ? "late" : days <= 3 ? "soon" : "ok";
  const label =
    days < 0
      ? `Atrasada ${-days} ${-days === 1 ? "día" : "días"}`
      : days === 0
        ? "Vence hoy"
        : days === 1
          ? "Queda 1 día"
          : `Quedan ${days} días`;
  const dateLabel = date.toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return { date, days, tone, label, dateLabel };
}

/** Lunes 00:00 de la semana de `d` (la semana va de lunes a domingo). */
export function startOfWeek(d: Date): Date {
  const copy = startOfDay(d);
  const day = copy.getDay(); // 0 = domingo
  copy.setDate(copy.getDate() + (day === 0 ? -6 : 1 - day));
  return copy;
}

export type DueFilter = "any" | "late" | "thisWeek" | "nextWeek";

/** ¿La orden cae en el filtro de entrega? Solo las que siguen en elaboración pueden coincidir. */
export function matchesDueFilter(
  order: Pick<ApiOrder, "paidAt" | "createdAt" | "status" | "paymentMode">,
  filter: DueFilter,
  now: Date = new Date()
): boolean {
  if (filter === "any") return true;
  const info = dueInfo(order, now);
  if (!info) return false;
  if (filter === "late") return info.days < 0;

  const monday = startOfWeek(now);
  const nextMonday = new Date(monday.getTime() + 7 * DAY_MS);
  const afterNext = new Date(monday.getTime() + 14 * DAY_MS);
  if (filter === "thisWeek") return info.days >= 0 && info.date < nextMonday;
  return info.date >= nextMonday && info.date < afterNext;
}
