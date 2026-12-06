"use client";

import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface VariantRow {
  size: string;
  color: string;
  stock: number;
  soldOut: boolean;
}

interface VariantTableProps {
  value: VariantRow[];
  onChange: (variants: VariantRow[]) => void;
  sizes: string[];
  /** Sobre pedido no lleva inventario: se esconde el stock (su valor se conserva), el color y la talla siguen. */
  madeToOrder: boolean;
  /** Debajo de este número de filas, el botón de quitar se deshabilita (siempre debe quedar al menos una). Default 1. */
  minRows?: number;
}

/**
 * Una fila por combinación de talla y color. A diferencia de una grilla
 * fija, una talla puede repetirse con otro color (el mismo producto en
 * varios colores) o no aparecer. La usan `VariantManager` (producto suelto)
 * y `ComponentManager` (una tabla por prenda de un set).
 *
 * Cada fila: talla, color, stock (solo si no es sobre pedido), «Disponible /
 * Agotada» y quitar. En teléfono la fila cabe en una línea; el stock, cuando
 * hay, baja a una segunda.
 */
export function VariantTable({ value, onChange, sizes, madeToOrder, minRows = 1 }: VariantTableProps) {
  function addVariant() {
    onChange([...value, { size: sizes[0] ?? "", color: "", stock: 0, soldOut: false }]);
  }

  function removeVariant(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  function updateVariant(index: number, patch: Partial<VariantRow>) {
    onChange(value.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  }

  const columns = madeToOrder
    ? "grid-cols-[4.25rem_minmax(0,1fr)_auto_auto]"
    : "grid-cols-[4.25rem_minmax(0,1fr)_auto_auto] md:grid-cols-[4.25rem_minmax(0,1fr)_5rem_auto_auto]";

  return (
    <div className="flex flex-col gap-1.5">
      {value.map((variant, index) => (
        <div key={index} className={cn("grid items-center gap-1.5 rounded-lg bg-muted/50 p-1.5", columns)}>
          <Select value={variant.size} onValueChange={(v) => updateVariant(index, { size: v ?? sizes[0] })}>
            <SelectTrigger className="h-9 w-full md:h-8" aria-label="Talla">
              <SelectValue>{(v: string) => v}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {sizes.map((size) => (
                <SelectItem key={size} value={size}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            value={variant.color}
            onChange={(e) => updateVariant(index, { color: e.target.value })}
            placeholder="Color"
            aria-label="Color (opcional)"
            className="h-9 md:h-8"
          />

          {!madeToOrder && (
            <Input
              type="number"
              min={0}
              inputMode="numeric"
              value={variant.stock}
              onChange={(e) => updateVariant(index, { stock: Math.max(0, Number(e.target.value) || 0) })}
              placeholder="Stock"
              aria-label="Stock"
              className="order-last col-span-4 h-9 md:order-none md:col-span-1 md:h-8"
            />
          )}

          <button
            type="button"
            aria-pressed={variant.soldOut}
            onClick={() => updateVariant(index, { soldOut: !variant.soldOut })}
            className={cn(
              "h-9 w-[5.25rem] rounded-lg border text-[13px] font-semibold transition-colors md:h-8",
              variant.soldOut
                ? "border-transparent bg-chip-red text-chip-red-fg"
                : "border-line bg-card text-muted-foreground hover:bg-muted"
            )}
          >
            {variant.soldOut ? "Agotada" : "Disponible"}
          </button>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={value.length <= minRows}
            onClick={() => removeVariant(index)}
            aria-label="Quitar esta fila"
          >
            <Trash2 className="size-3.5 text-muted-foreground" />
          </Button>
        </div>
      ))}

      <Button type="button" variant="outline" className="h-9 w-fit gap-1.5 text-[13px] md:h-8" onClick={addVariant}>
        <Plus className="size-3.5" />
        Agregar talla o color
      </Button>
    </div>
  );
}
