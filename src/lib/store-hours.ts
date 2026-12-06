import type { ApiStoreStatus, ClosedDaySchedule } from "@/types/settings";

/**
 * Horario de pedidos de la tienda, tal como lo ve quien lo edita. La API guarda
 * una sola ventana *cerrada* por día (`ClosedDaySchedule`); aquí se piensa al
 * revés — «¿a qué hora abre y a qué hora cierra?» — porque así lo piensa la
 * clienta (por ejemplo «de jueves 6 pm a sábado 5 pm»).
 */

/** «Todo el día» es la ventana completa — el mismo valor con el que la API cierra un día entero. */
export const FULL_DAY: Pick<ClosedDaySchedule, "startTime" | "endTime"> = {
  startTime: "00:00",
  endTime: "23:59",
};
export const DAY_START = "00:00";
export const DAY_END = "23:59";

export type DayMode = "OPEN" | "CLOSED" | "PARTIAL";

export interface DayView {
  mode: DayMode;
  /** Solo importa en `PARTIAL` — `"00:00"` significa «sin restricción por la mañana». */
  opensAt: string;
  /** Solo importa en `PARTIAL` — `"23:59"` significa «sin restricción por la noche». */
  closesAt: string;
}

export const FULLY_OPEN: DayView = { mode: "OPEN", opensAt: DAY_START, closesAt: DAY_END };
export const FULLY_CLOSED: DayView = { mode: "CLOSED", opensAt: DAY_START, closesAt: DAY_END };

/**
 * Orden de despliegue lunes-a-domingo (más natural para leer una semana),
 * aunque `value` sigue la convención de la API (0 = domingo … 6 = sábado,
 * igual que `Date.getUTCDay()`) — no reordenar los `value`, solo el orden en
 * que se listan aquí.
 */
export const DAYS: { value: number; label: string }[] = [
  { value: 1, label: "Lunes" },
  { value: 2, label: "Martes" },
  { value: 3, label: "Miércoles" },
  { value: 4, label: "Jueves" },
  { value: 5, label: "Viernes" },
  { value: 6, label: "Sábado" },
  { value: 0, label: "Domingo" },
];

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60)
    .toString()
    .padStart(2, "0");
  const m = (minutes % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

const addMinute = (time: string) => minutesToTime(timeToMinutes(time) + 1);
const subtractMinute = (time: string) => minutesToTime(timeToMinutes(time) - 1);

/**
 * Traduce la ventana *cerrada* que guarda la API a cómo se ve en pantalla.
 * Solo hay una ventana cerrada por día (restricción real de la API), así que un
 * día parcial únicamente puede restringir la apertura O el cierre, nunca los
 * dos — justo lo que necesita el caso real («abre tarde» un día, «cierra
 * temprano» otro). Una ventana que no toca ningún extremo del día (cerrado a
 * media tarde) esta pantalla no puede producirla, pero si ya existe en la API
 * se muestra igual, sin inventar un valor.
 */
export function viewFromSchedule(schedule: ClosedDaySchedule | undefined): DayView {
  if (!schedule) return FULLY_OPEN;
  if (schedule.startTime === DAY_START && schedule.endTime === DAY_END) return FULLY_CLOSED;
  if (schedule.startTime === DAY_START) {
    // Cerrado de medianoche hasta `endTime` → abre justo después.
    return { mode: "PARTIAL", opensAt: addMinute(schedule.endTime), closesAt: DAY_END };
  }
  if (schedule.endTime === DAY_END) {
    // Cerrado desde `startTime` hasta medianoche → cierra justo antes.
    return { mode: "PARTIAL", opensAt: DAY_START, closesAt: subtractMinute(schedule.startTime) };
  }
  // No toca ningún extremo del día: se muestra tal cual llegó.
  return { mode: "PARTIAL", opensAt: schedule.endTime, closesAt: schedule.startTime };
}

/** El inverso de `viewFromSchedule` — `null` cuando se restringieron los dos lados a la vez, algo que una sola ventana cerrada no puede representar. */
export function scheduleFromView(day: number, view: DayView): ClosedDaySchedule | undefined | null {
  if (view.mode === "OPEN") return undefined;
  if (view.mode === "CLOSED") return { day, ...FULL_DAY };

  const opensRestricted = view.opensAt !== DAY_START;
  const closesRestricted = view.closesAt !== DAY_END;
  if (opensRestricted && closesRestricted) return null;
  if (opensRestricted) return { day, startTime: DAY_START, endTime: subtractMinute(view.opensAt) };
  if (closesRestricted) return { day, startTime: addMinute(view.closesAt), endTime: DAY_END };
  return undefined; // «Horario limitado» sin restringir ningún lado todavía = abierto todo el día.
}

/** Qué se limita en un día parcial: la apertura, el cierre o (solo si ya venía así de la API) los dos. */
export type PartialLimit = "opens" | "closes" | "both";

export function partialLimit(view: DayView): PartialLimit {
  const opensRestricted = view.opensAt !== DAY_START;
  const closesRestricted = view.closesAt !== DAY_END;
  if (opensRestricted && closesRestricted) return "both";
  return closesRestricted ? "closes" : "opens";
}

/** Los tramos del día (en minutos desde medianoche) en que se reciben pedidos — para la barra de 24 horas. */
export function openRanges(view: DayView): [number, number][] {
  const end = 24 * 60;
  if (view.mode === "OPEN") return [[0, end]];
  if (view.mode === "CLOSED") return [];
  const opens = timeToMinutes(view.opensAt);
  const closes = view.closesAt === DAY_END ? end : timeToMinutes(view.closesAt);
  // Cierre a media tarde que ya venía de la API: abierto antes y después de ese hueco.
  if (view.opensAt !== DAY_START && view.closesAt !== DAY_END && closes < opens) {
    return [
      [0, closes],
      [opens, end],
    ];
  }
  return closes > opens ? [[opens, closes]] : [];
}

/** «Cerrado», «Todo el día», «Desde 18:00», «Hasta 17:00». */
export function daySummary(view: DayView): string {
  if (view.mode === "OPEN") return "Todo el día";
  if (view.mode === "CLOSED") return "Cerrado";
  const limit = partialLimit(view);
  if (limit === "opens") return `Desde ${view.opensAt}`;
  if (limit === "closes") return `Hasta ${view.closesAt}`;
  return `${view.opensAt} – ${view.closesAt}`;
}

const lower = (label: string) => label.toLowerCase();

function joinNatural(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} y ${parts[parts.length - 1]}`;
}

/** Los días en que sí se reciben pedidos, para frases como «lunes, martes y jueves desde las 18:00». */
export function openDaysPhrase(views: Record<number, DayView>): string {
  const parts: string[] = [];
  for (const day of DAYS) {
    const view = views[day.value] ?? FULLY_OPEN;
    if (view.mode === "CLOSED") continue;
    const name = lower(day.label);
    if (view.mode === "OPEN") parts.push(name);
    else {
      const limit = partialLimit(view);
      if (limit === "opens") parts.push(`${name} desde las ${view.opensAt}`);
      else if (limit === "closes") parts.push(`${name} hasta las ${view.closesAt}`);
      else parts.push(`${name} de ${view.opensAt} a ${view.closesAt}`);
    }
  }
  return joinNatural(parts);
}

/** La línea que resume la semana: «Se reciben pedidos: … Los demás días está cerrada.» */
export function weekSummary(views: Record<number, DayView>): string {
  const phrase = openDaysPhrase(views);
  if (!phrase) return "Ningún día recibe pedidos.";
  const closed = DAYS.filter((d) => (views[d.value] ?? FULLY_OPEN).mode === "CLOSED").length;
  if (closed === 0) return `Se reciben pedidos: ${phrase}.`;
  return `Se reciben pedidos: ${phrase}. Los demás días está cerrada.`;
}

export function closedDayCount(views: Record<number, DayView>): number {
  return DAYS.filter((d) => (views[d.value] ?? FULLY_OPEN).mode === "CLOSED").length;
}

function formatClockIn(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleTimeString("es-MX", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

function dayKeyIn(date: Date, timeZone: string): string {
  return date.toLocaleDateString("en-CA", { timeZone });
}

/** «Abre hoy a las 18:00», «Abre mañana a las 00:00», «Abre el lunes a las 09:00» — `null` si no hay próxima apertura. */
export function nextOpeningLabel(status: ApiStoreStatus, now: Date = new Date()): string | null {
  if (status.open || !status.nextOpenAt) return null;
  const timeZone = status.timezone;
  const time = formatClockIn(status.nextOpenAt, timeZone);
  const next = new Date(status.nextOpenAt);
  const today = dayKeyIn(now, timeZone);
  if (dayKeyIn(next, timeZone) === today) return `Abre hoy a las ${time}`;
  const tomorrow = dayKeyIn(new Date(now.getTime() + 24 * 3600 * 1000), timeZone);
  if (dayKeyIn(next, timeZone) === tomorrow) return `Abre mañana a las ${time}`;
  const weekday = next.toLocaleDateString("es-MX", { timeZone, weekday: "long" });
  return `Abre el ${weekday} a las ${time}`;
}
