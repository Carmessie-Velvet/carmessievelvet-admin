"use client";

import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { customPeriod, PERIOD_PRESETS, presetPeriod, todayInput, type Period } from "@/lib/period";
import { cn } from "@/lib/utils";

const chipBase = "h-9 shrink-0 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8";
const dateInput =
  "h-9 w-full min-w-0 rounded-lg border border-line bg-card px-2 text-[13px] md:h-8 md:w-36 focus-visible:border-primary focus-visible:outline-none";

/**
 * El periodo de «Cómo va el negocio»: atajos (7, 30, 90 días, 1 año) y un
 * rango libre «Desde / Hasta». En escritorio el rango libre se ve siempre; en
 * teléfono queda detrás de «Otro rango» para no ocupar la pantalla de más.
 */
export function PeriodPicker({ period, onChange }: { period: Period; onChange: (next: Period) => void }) {
  const [open, setOpen] = useState(period.key === "custom");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [today] = useState(() => todayInput());

  const candidate = customPeriod(from, to);
  const reversed = Boolean(from && to && !candidate);

  return (
    <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-3">
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:gap-2 md:overflow-visible md:px-0">
        {PERIOD_PRESETS.map((p) => {
          const on = period.key === p.key;
          return (
            <button
              key={p.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(presetPeriod(p.key))}
              className={cn(chipBase, on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted")}
            >
              {p.chip}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={period.key === "custom"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            chipBase,
            "inline-flex items-center gap-1.5 md:hidden",
            period.key === "custom" ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
          )}
        >
          <CalendarRange className="size-3.5" aria-hidden="true" />
          {period.key === "custom" ? period.label : "Otro rango"}
        </button>
      </div>

      <form
        className={cn(
          "items-end gap-2 md:flex md:items-center md:border-l md:border-border md:pl-3",
          open ? "grid grid-cols-2" : "hidden"
        )}
        onSubmit={(event) => {
          event.preventDefault();
          if (candidate) onChange(candidate);
        }}
      >
        <label className="flex flex-col gap-0.5 text-xs font-semibold text-muted-foreground md:flex-row md:items-center md:gap-1.5">
          Desde
          <input
            type="date"
            value={from}
            max={to || today}
            onChange={(e) => setFrom(e.target.value)}
            className={dateInput}
          />
        </label>
        <label className="flex flex-col gap-0.5 text-xs font-semibold text-muted-foreground md:flex-row md:items-center md:gap-1.5">
          Hasta
          <input
            type="date"
            value={to}
            min={from || undefined}
            max={today}
            onChange={(e) => setTo(e.target.value)}
            className={dateInput}
          />
        </label>
        <Button type="submit" className="col-span-2 h-9 px-4 md:col-span-1 md:h-8" disabled={!candidate}>
          Aplicar
        </Button>
        {reversed && <p className="col-span-2 text-xs text-chip-red-fg md:col-span-1">«Hasta» no puede ser antes que «Desde».</p>}
      </form>
    </div>
  );
}
