"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { customPeriod, PERIOD_PRESETS, presetPeriod, todayInput, type Period, type PeriodKey } from "@/lib/period";

const CUSTOM = "custom";

const dateInput =
  "h-9 w-full min-w-0 rounded-lg border border-line bg-card px-2 text-[13px] md:h-8 md:w-36 focus-visible:border-primary focus-visible:outline-none";

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * El periodo de «Hoy» como menú compacto junto al título (2026-12, a pedido de
 * la clienta): las cifras de ventas van justo debajo del título, como en el
 * Dashboard de antes, así que el periodo ya no ocupa un renglón propio. Atajos
 * (7, 30, 90 días, 1 año) y «Otro rango…», que abre `PeriodRangeForm`; la
 * página lo pinta debajo del encabezado mientras `rangeOpen` es true.
 */
export function PeriodSelect({
  period,
  rangeOpen,
  onChange,
  onOpenRange,
}: {
  period: Period;
  rangeOpen: boolean;
  onChange: (next: Period) => void;
  onOpenRange: () => void;
}) {
  const customLabel = period.key === "custom" ? capitalize(period.label) : "Otro rango…";
  const labelFor = (key: string) =>
    key === CUSTOM ? customLabel : capitalize(PERIOD_PRESETS.find((p) => p.key === key)?.label ?? period.label);

  return (
    <Select
      value={rangeOpen ? CUSTOM : period.key}
      onValueChange={(v) => {
        if (!v) return;
        if (v === CUSTOM) onOpenRange();
        else onChange(presetPeriod(v as Exclude<PeriodKey, "custom">));
      }}
    >
      <SelectTrigger className="h-9 w-44 md:w-48" aria-label="Periodo">
        <SelectValue>{(v: string) => labelFor(v)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {PERIOD_PRESETS.map((p) => (
          <SelectItem key={p.key} value={p.key}>
            {capitalize(p.label)}
          </SelectItem>
        ))}
        <SelectItem value={CUSTOM}>{customLabel}</SelectItem>
      </SelectContent>
    </Select>
  );
}

/** El rango libre «Desde / Hasta» que abre «Otro rango…» del menú de periodo. */
export function PeriodRangeForm({ onApply }: { onApply: (next: Period) => void }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [today] = useState(() => todayInput());

  const candidate = customPeriod(from, to);
  const reversed = Boolean(from && to && !candidate);

  return (
    <form
      className="grid grid-cols-2 items-end gap-2 md:flex md:items-center md:justify-end"
      onSubmit={(event) => {
        event.preventDefault();
        if (candidate) onApply(candidate);
      }}
    >
      <label className="flex min-w-0 flex-col gap-0.5 text-xs font-semibold text-muted-foreground md:flex-row md:items-center md:gap-1.5">
        Desde
        <input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} className={dateInput} />
      </label>
      <label className="flex min-w-0 flex-col gap-0.5 text-xs font-semibold text-muted-foreground md:flex-row md:items-center md:gap-1.5">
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
  );
}
