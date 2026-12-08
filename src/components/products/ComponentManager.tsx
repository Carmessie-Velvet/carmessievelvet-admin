"use client";

import { Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { VariantTable, type VariantRow } from "@/components/products/VariantTable";

interface ProductComponent {
  name: string;
  variants: VariantRow[];
}

interface ComponentManagerProps {
  value: ProductComponent[];
  onChange: (components: ProductComponent[]) => void;
  sizes: string[];
  /** Igual que en `VariantTable` — sobre pedido esconde el stock, no el color ni la talla. */
  madeToOrder: boolean;
}

/** Una fila por talla, como el arranque de un producto suelto — el admin quita o agrega desde ahí. */
function defaultVariants(sizes: string[]): VariantRow[] {
  return sizes.map((size) => ({ size, color: "", stock: 0, soldOut: false }));
}

/**
 * Las «prendas» de un set (Top, Parte de abajo…): cada una con su nombre y
 * su propia tabla de talla y color, porque quien compra elige talla por
 * prenda. Un set lleva al menos dos, lo valida el formulario al guardar.
 */
export function ComponentManager({ value, onChange, sizes, madeToOrder }: ComponentManagerProps) {
  function addComponent() {
    onChange([...value, { name: "", variants: defaultVariants(sizes) }]);
  }

  function removeComponent(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  function updateComponent(index: number, patch: Partial<ProductComponent>) {
    onChange(value.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  return (
    <div className="flex flex-col gap-2.5">
      {value.map((component, componentIndex) => (
        <div key={componentIndex} className="flex flex-col gap-2 rounded-xl border border-border p-2.5 md:p-3">
          <div className="flex items-center gap-2">
            <Input
              value={component.name}
              onChange={(e) => updateComponent(componentIndex, { name: e.target.value })}
              placeholder='Nombre de la prenda (ej. "Top")'
              aria-label="Nombre de la prenda"
              className="h-9 flex-1 font-semibold md:h-8"
            />
            <Button
              type="button"
              variant="ghost"
              className="h-9 gap-1 px-2 text-[13px] text-muted-foreground md:h-8"
              onClick={() => removeComponent(componentIndex)}
              aria-label="Quitar esta prenda"
              title="Quitar esta prenda"
            >
              <Trash2 className="size-3.5" />
              <span className="hidden sm:inline">Quitar prenda</span>
            </Button>
          </div>

          <VariantTable
            value={component.variants}
            onChange={(variants) => updateComponent(componentIndex, { variants })}
            sizes={sizes}
            madeToOrder={madeToOrder}
          />
        </div>
      ))}

      <Button type="button" variant="outline" className="h-9 w-fit gap-1.5 text-[13px] md:h-8" onClick={addComponent}>
        <Plus className="size-3.5" />
        Agregar prenda
      </Button>
      {value.length < 2 && (
        <p className="text-xs text-muted-foreground">
          Un set lleva al menos 2 prendas. La compradora elige la talla de cada una.
        </p>
      )}
    </div>
  );
}
