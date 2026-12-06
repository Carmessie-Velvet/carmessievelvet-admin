/**
 * El periodo de «Cómo va el negocio»: los últimos 7, 30, 90 días, el último
 * año o un rango libre entre dos fechas. Cada uno ya lleva el `from`/`to`
 * que se le manda a la API de estadísticas.
 */
export type PeriodKey = "7" | "30" | "90" | "365" | "custom";

export interface Period {
  key: PeriodKey;
  from: Date;
  to: Date;
  /** «Últimos 30 días», «1 dic – 5 dic». */
  label: string;
}

export const PERIOD_PRESETS: { key: Exclude<PeriodKey, "custom">; chip: string; label: string }[] = [
  { key: "7", chip: "7 días", label: "últimos 7 días" },
  { key: "30", chip: "30 días", label: "últimos 30 días" },
  { key: "90", chip: "90 días", label: "últimos 90 días" },
  { key: "365", chip: "1 año", label: "último año" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

export function presetPeriod(key: Exclude<PeriodKey, "custom">, now: Date = new Date()): Period {
  const preset = PERIOD_PRESETS.find((p) => p.key === key) ?? PERIOD_PRESETS[1];
  return {
    key: preset.key,
    from: new Date(now.getTime() - Number(preset.key) * DAY_MS),
    to: now,
    label: preset.label,
  };
}

/** `YYYY-MM-DD` de un `<input type="date">` → ese día a las 00:00 en hora local (no UTC, que lo corre un día en México). */
export function parseDateInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Hoy como `YYYY-MM-DD` local — el tope de los selectores de fecha. */
export function todayInput(now: Date = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mm}-${dd}`;
}

function shortDate(date: Date): string {
  return date.toLocaleDateString("es-MX", { day: "numeric", month: "short" }).replace(".", "");
}

/** Un rango libre: de las 00:00 del primer día al último instante del segundo. */
export function customPeriod(fromInput: string, toInput: string): Period | null {
  const from = parseDateInput(fromInput);
  const toDay = parseDateInput(toInput);
  if (!from || !toDay || from.getTime() > toDay.getTime()) return null;
  const to = new Date(toDay.getFullYear(), toDay.getMonth(), toDay.getDate(), 23, 59, 59, 999);
  const label = from.toDateString() === toDay.toDateString() ? shortDate(from) : `${shortDate(from)} – ${shortDate(toDay)}`;
  return { key: "custom", from, to, label };
}
