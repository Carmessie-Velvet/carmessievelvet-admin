"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PanelLink } from "@/components/today/panels";
import type { WeekColumn, WeekKey } from "@/lib/today";
import { cn } from "@/lib/utils";

/** Cuántas filas se listan por columna; el resto se ve en Producción. */
const MAX_ROWS = 5;

/**
 * «Producción por fecha de entrega»: cuatro columnas (atrasado, esta semana,
 * próxima semana, más adelante) con las piezas que vencen en cada una. Se
 * toca una columna para ver qué prendas, de qué órdenes y para cuándo. Abre
 * en la primera que tenga algo, que es la más urgente.
 */
export function ProductionByDate({ columns }: { columns: WeekColumn[] | null }) {
  const [chosen, setChosen] = useState<WeekKey | null>(null);

  const first = columns?.find((c) => c.pieces > 0)?.key ?? "thisWeek";
  const activeKey = chosen ?? first;
  const active = columns?.find((c) => c.key === activeKey);
  const total = columns?.reduce((sum, c) => sum + c.pieces, 0) ?? 0;

  return (
    <Card className="gap-2.5 px-3 py-3 md:px-5 md:py-4">
      <div className="flex items-start justify-between gap-3 px-1 md:px-0">
        <div className="min-w-0">
          <h2 className="text-sm leading-snug font-black">Producción por fecha de entrega</h2>
          <p className="text-xs leading-snug text-muted-foreground">
            Toca una columna para ver qué piezas hay que coser.
          </p>
        </div>
        <PanelLink href={`/produccion?vista=${active && active.pieces > 0 ? activeKey : "all"}`}>Abrir producción</PanelLink>
      </div>

      {!columns ? (
        <div className="flex items-center justify-center py-8 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-1.5 md:gap-2" role="tablist" aria-label="Fecha de entrega">
            {columns.map((c) => {
              const on = c.key === activeKey;
              const alert = c.key === "late" && c.pieces > 0;
              return (
                <button
                  key={c.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setChosen(c.key)}
                  className={cn(
                    "flex min-w-0 flex-col items-start gap-0.5 rounded-xl border px-2.5 py-2 text-left transition-colors md:px-3.5",
                    on ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-line bg-card hover:bg-muted/60"
                  )}
                >
                  <span className="text-[11px] leading-tight font-bold md:text-xs">{c.label}</span>
                  <span
                    className={cn(
                      "text-xl leading-none font-black tracking-tight tabular-nums md:text-2xl",
                      alert && "text-chip-red-fg",
                      c.pieces === 0 && "text-muted-foreground/60"
                    )}
                  >
                    {c.pieces}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{c.pieces === 1 ? "pieza" : "piezas"}</span>
                </button>
              );
            })}
          </div>

          {total === 0 ? (
            <p className="px-1 py-2 text-[13px] text-muted-foreground">
              No hay nada por coser: todas las órdenes pagadas ya salieron del taller.
            </p>
          ) : !active || active.rows.length === 0 ? (
            <p className="px-1 py-2 text-[13px] text-muted-foreground">Nada que coser en esta fecha.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {active.rows.slice(0, MAX_ROWS).map((row) => (
                <li
                  key={row.key}
                  className="grid grid-cols-[1fr_auto] items-start gap-x-3 gap-y-0.5 px-1 py-2 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_7.5rem] md:items-center md:px-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] leading-snug font-bold">{row.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{row.meta}</p>
                  </div>
                  <p
                    className={cn(
                      "text-right text-xs font-bold whitespace-nowrap md:order-3",
                      row.late ? "text-chip-red-fg" : "text-foreground"
                    )}
                  >
                    {row.dueLabel}
                  </p>
                  <p className="col-span-2 flex flex-wrap gap-x-1.5 text-xs text-muted-foreground md:order-2 md:col-span-1">
                    {row.orders.slice(0, 3).map((o, i) => (
                      <span key={o.id}>
                        <Link href={`/ordenes/${o.id}`} className="hover:text-primary hover:underline">
                          {o.number}
                        </Link>
                        {i < Math.min(row.orders.length, 3) - 1 ? "," : ""}
                      </span>
                    ))}
                    {row.orders.length > 3 && <span>+{row.orders.length - 3}</span>}
                  </p>
                </li>
              ))}
              {active.rows.length > MAX_ROWS && (
                <li className="px-1 py-2 text-xs text-muted-foreground md:px-0">
                  y {active.rows.length - MAX_ROWS} más —{" "}
                  <Link href={`/produccion?vista=${activeKey}`} className="font-bold text-primary hover:underline">
                    verlas en Producción
                  </Link>
                </li>
              )}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
