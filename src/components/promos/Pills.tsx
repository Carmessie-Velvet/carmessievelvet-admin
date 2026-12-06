"use client";

import { cn } from "@/lib/utils";

/**
 * Una sola opción entre varias, como botones redondeados («Porcentaje» /
 * «Monto fijo»; «Sin fecha de fin» / «En una fecha» / «Después de unas
 * horas»). Mismo tamaño compacto que los filtros de las listas.
 */
export function Pills<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Para lectores de pantalla: qué se está eligiendo. */
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-1.5", className)}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-9 shrink-0 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
              on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
