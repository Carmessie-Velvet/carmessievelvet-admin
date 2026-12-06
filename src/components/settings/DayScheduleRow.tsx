"use client";

import {
  DAY_END,
  DAY_START,
  FULLY_CLOSED,
  FULLY_OPEN,
  daySummary,
  openRanges,
  partialLimit,
  type DayMode,
  type DayView,
} from "@/lib/store-hours";
import { cn } from "@/lib/utils";

const MODES: { mode: DayMode; label: string; short: string; on: string }[] = [
  { mode: "OPEN", label: "Abierto", short: "Abierto", on: "bg-chip-green text-chip-green-fg" },
  { mode: "PARTIAL", label: "Horario limitado", short: "Limitado", on: "bg-chip-amber text-chip-amber-fg" },
  { mode: "CLOSED", label: "Cerrado", short: "Cerrado", on: "bg-chip-red text-chip-red-fg" },
];

/** Las horas que se proponen al pasar a «Horario limitado» o al cambiar de «Abre más tarde» a «Cierra antes». */
const DEFAULT_OPENS_AT = "18:00";
const DEFAULT_CLOSES_AT = "17:00";

const TIME_INPUT =
  "h-9 w-[7.25rem] rounded-lg border border-input bg-card px-2 text-[13px] font-bold tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-8";

function Timeline({ view }: { view: DayView }) {
  const ranges = openRanges(view);
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={daySummary(view)}>
      {ranges.map(([from, to]) => (
        <span
          key={`${from}-${to}`}
          className="absolute inset-y-0 rounded-full bg-chip-green-fg/70"
          style={{ left: `${(from / 1440) * 100}%`, width: `${((to - from) / 1440) * 100}%` }}
        />
      ))}
    </div>
  );
}

/**
 * Un día de la semana: su nombre, si se reciben pedidos («Abierto», «Horario
 * limitado» o «Cerrado»), una barra de 24 horas con lo que queda abierto y, si el
 * horario es limitado, a qué hora abre o cierra. En teléfono cada día es una
 * fila de dos líneas; en pantalla ancha, una sola línea.
 */
export function DayScheduleRow({
  label,
  view,
  onChange,
}: {
  label: string;
  view: DayView;
  onChange: (view: DayView) => void;
}) {
  const partial = view.mode === "PARTIAL";
  const limit = partial ? partialLimit(view) : null;

  function pickMode(mode: DayMode) {
    if (mode === view.mode) return;
    if (mode === "OPEN") onChange(FULLY_OPEN);
    else if (mode === "CLOSED") onChange(FULLY_CLOSED);
    else onChange({ mode: "PARTIAL", opensAt: DEFAULT_OPENS_AT, closesAt: DAY_END });
  }

  function pickLimit(next: "opens" | "closes") {
    if (next === limit) return;
    onChange(
      next === "opens"
        ? { mode: "PARTIAL", opensAt: DEFAULT_OPENS_AT, closesAt: DAY_END }
        : { mode: "PARTIAL", opensAt: DAY_START, closesAt: DEFAULT_CLOSES_AT }
    );
  }

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-card px-3 py-2.5 md:grid-cols-[4.75rem_auto_minmax(0,1fr)_5.25rem] md:border-0 md:bg-transparent md:px-0 md:py-1.5">
      <span className="order-1 text-sm font-black">{label}</span>

      <div
        role="radiogroup"
        aria-label={`Pedidos el ${label.toLowerCase()}`}
        className="order-3 col-span-2 grid grid-cols-3 gap-0.5 rounded-full border border-line bg-muted/50 p-0.5 md:order-2 md:col-span-1 md:inline-flex"
      >
        {MODES.map((option) => {
          const on = option.mode === view.mode;
          return (
            <button
              key={option.mode}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pickMode(option.mode)}
              className={cn(
                "h-8 rounded-full px-3 text-[13px] font-bold transition-colors md:h-7",
                on ? option.on : "text-muted-foreground hover:bg-card hover:text-foreground"
              )}
            >
              <span className="md:hidden">{option.short}</span>
              <span className="max-md:hidden">{option.label}</span>
            </button>
          );
        })}
      </div>

      <div className="order-4 col-span-2 md:order-3 md:col-span-1">
        <Timeline view={view} />
      </div>

      <span
        className={cn(
          "order-2 text-right text-[13px] font-bold tabular-nums md:order-4",
          view.mode === "CLOSED" ? "text-chip-red-fg" : view.mode === "PARTIAL" ? "text-chip-amber-fg" : "text-chip-green-fg"
        )}
      >
        {daySummary(view)}
      </span>

      {partial && (
        <div className="order-5 col-span-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-muted/60 px-2.5 py-2 md:col-span-3 md:col-start-2 md:py-1.5">
          <div role="radiogroup" aria-label="Qué se limita" className="flex gap-1.5">
              {(
                [
                  ["opens", "Abre más tarde"],
                  ["closes", "Cierra antes"],
                ] as const
              ).map(([value, text]) => {
                const on = limit === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => pickLimit(value)}
                    className={cn(
                      "h-8 rounded-full border px-3 text-xs font-bold transition-colors md:h-7",
                      on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
                    )}
                  >
                    {text}
                  </button>
                );
              })}
          </div>

          {limit === "opens" && (
            <label className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
              Abre a las
              <input
                type="time"
                value={view.opensAt}
                onChange={(e) => e.target.value && onChange({ ...view, opensAt: e.target.value })}
                className={TIME_INPUT}
              />
            </label>
          )}
          {limit === "closes" && (
            <label className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
              Cierra a las
              <input
                type="time"
                value={view.closesAt}
                onChange={(e) => e.target.value && onChange({ ...view, closesAt: e.target.value })}
                className={TIME_INPUT}
              />
            </label>
          )}
          {limit === "both" && (
            <>
              <label className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                Abre a las
                <input
                  type="time"
                  value={view.opensAt}
                  onChange={(e) => e.target.value && onChange({ ...view, opensAt: e.target.value })}
                  className={TIME_INPUT}
                />
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                Cierra a las
                <input
                  type="time"
                  value={view.closesAt}
                  onChange={(e) => e.target.value && onChange({ ...view, closesAt: e.target.value })}
                  className={TIME_INPUT}
                />
              </label>
              <p className="basis-full text-xs text-muted-foreground">
                Este día se guardó con un cierre a media tarde. Elige «Abre más tarde» o «Cierra antes» para cambiarlo.
              </p>
            </>
          )}
        </div>
      )}
    </li>
  );
}
