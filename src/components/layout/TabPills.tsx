"use client";

import { cn } from "@/lib/utils";

/**
 * Las pestañas de una pantalla («Cupones · 4», «Descuentos · 2»): botones
 * redondeados que en teléfono se deslizan de lado si no caben.
 */
export function TabPills<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: { key: T; label: string; count?: number }[];
  value: T;
  onChange: (key: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:gap-2 md:overflow-visible md:px-0", className)} role="tablist">
      {tabs.map((tab) => {
        const on = value === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(tab.key)}
            className={cn(
              "h-9 shrink-0 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
              on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
            )}
          >
            {tab.label}
            {tab.count !== undefined && ` · ${tab.count}`}
          </button>
        );
      })}
    </div>
  );
}
