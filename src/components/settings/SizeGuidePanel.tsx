"use client";

import { Input } from "@/components/ui/input";
import { Panel } from "@/components/today/panels";
import { FIELD } from "@/components/promos/form-bits";
import { GARMENTS, MAX_CM, MIN_CM, type GuideForm } from "@/lib/size-guide";
import type { SizeGuideField, SizeGuideGarment } from "@/types/size-guide";

/**
 * La tabla de medidas de una prenda: una fila por talla y una columna por
 * medida que esa prenda lleva (el corset solo el pecho, el pantalón también el
 * largo). Todo en centímetros. La aclaración de abajo es una sola por prenda.
 */
export function SizeGuidePanel({
  garment,
  form,
  onChange,
}: {
  garment: SizeGuideGarment;
  form: GuideForm;
  onChange: (next: GuideForm) => void;
}) {
  const meta = GARMENTS.find((g) => g.garment === garment);
  const table = form[garment];
  if (!meta || !table) return null;

  const columns = `3rem repeat(${meta.fields.length}, minmax(0, 1fr))`;

  function setValue(size: string, field: SizeGuideField, value: string) {
    onChange({
      ...form,
      [garment]: {
        ...table,
        sizes: table.sizes.map((row) => (row.size === size ? { ...row, values: { ...row.values, [field]: value } } : row)),
      },
    });
  }

  return (
    <Panel title={meta.title} subtitle={`${meta.hint} En centímetros.`}>
      <div className="flex flex-col gap-2">
        <div className="grid items-end gap-2 px-0.5 text-xs font-bold text-muted-foreground" style={{ gridTemplateColumns: columns }}>
          <span>Talla</span>
          {meta.fields.map(({ field, label }) => (
            <span key={field}>{label}</span>
          ))}
        </div>
        {table.sizes.map((row) => (
          <div key={row.size} className="grid items-center gap-2" style={{ gridTemplateColumns: columns }}>
            <span className="px-0.5 text-sm font-black">{row.size}</span>
            {meta.fields.map(({ field, label }) => (
              <Input
                key={field}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                aria-label={`${meta.title}, talla ${row.size}: ${label.toLowerCase()} en centímetros`}
                placeholder={`${MIN_CM}–${MAX_CM}`}
                value={row.values[field] ?? ""}
                onChange={(e) => setValue(row.size, field, e.target.value.replace(/[^\d]/g, ""))}
                maxLength={3}
                className={FIELD}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`note-${garment}`} className="text-sm leading-none font-medium">
          Aclaración <span className="font-normal text-muted-foreground">(opcional)</span>
        </label>
        <Input
          id={`note-${garment}`}
          value={table.note}
          onChange={(e) => onChange({ ...form, [garment]: { ...table, note: e.target.value } })}
          maxLength={200}
          placeholder="Ej. Todos son ajustables por la espalda."
          className={FIELD}
        />
      </div>
    </Panel>
  );
}
