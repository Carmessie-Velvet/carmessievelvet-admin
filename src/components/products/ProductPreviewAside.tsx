"use client";

import { Check, Circle } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import { buildProductChecklist } from "@/lib/product-checklist";
import { formatCurrency } from "@/lib/format-currency";
import type { ProductBaseValues } from "@/lib/product-schema";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

type Rows = ProductBaseValues["variants"];

/** Las tallas (con su color) tal como se verán; las agotadas, tachadas. */
function SizeChips({ rows }: { rows: Rows }) {
  if (rows.length === 0) return <span className="text-[11px] text-muted-foreground">Sin tallas todavía</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {rows.map((row, index) => (
        <span
          key={index}
          className={cn(
            "rounded border border-line px-1.5 py-0.5 text-[11px] leading-none font-bold",
            row.soldOut && "bg-muted text-muted-foreground line-through"
          )}
        >
          {row.size}
          {row.color.trim() ? ` · ${row.color.trim()}` : ""}
        </span>
      ))}
    </div>
  );
}

/** Los datos del formulario que alimentan la vista previa y la lista de pendientes. */
export function useProductChecklist(photoCount: number, isSet: boolean) {
  const { control } = useFormContext<ProductBaseValues>();
  const [name, price, description, categoryId, variants, components] = useWatch({
    control,
    name: ["name", "price", "description", "categoryId", "variants", "components"],
  });
  return {
    name,
    price,
    variants,
    components,
    ...buildProductChecklist(
      { name, price, description, categoryId, variants, components },
      { isSet, photoCount }
    ),
  };
}

/**
 * La columna de la derecha: cómo se verá el producto en la tienda (foto de
 * portada, nombre, precio y tallas) y, debajo, lo que todavía falta para
 * guardarlo bien. Se actualiza mientras se escribe.
 */
export function ProductPreviewAside({
  coverUrl,
  photoCount,
  isSet,
}: {
  coverUrl: string | null;
  photoCount: number;
  isSet: boolean;
}) {
  const { name, price, variants, components, items, missing } = useProductChecklist(photoCount, isSet);

  return (
    <Card className="gap-3 px-4 py-3.5">
      <h3 className="text-sm leading-snug font-black">Así se verá en la tienda</h3>

      {/* La tarjeta en miniatura: misma proporción (4/5), recorte centrado y mismo
          orden que en la tienda — foto arriba, nombre a la izquierda y precio a la derecha.
          Las tallas van debajo, a todo el ancho, porque con colores son muchas. */}
      <div className="flex flex-col gap-3">
        <div className="mx-auto w-44">
          <div className="aspect-[4/5] overflow-hidden bg-muted">
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverUrl} alt="Portada del producto" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center px-2 text-center text-[11px] text-muted-foreground">
                Sin foto
              </span>
            )}
          </div>
          <div className="flex items-baseline justify-between gap-2 px-0.5 pt-2">
            <p
              className={cn(
                "min-w-0 text-xs leading-tight font-semibold tracking-[0.05em] break-words uppercase",
                !name.trim() && "text-muted-foreground"
              )}
            >
              {name.trim() || "Nombre del artículo"}
            </p>
            <p className="shrink-0 text-[13px] font-extrabold">
              {Number(price) > 0 ? formatCurrency(Number(price)) : "$—"}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="text-[11px] font-semibold text-muted-foreground">Tallas</p>
          {isSet ? (
            <div className="flex flex-col gap-1.5">
              {components.length === 0 && (
                <span className="text-[11px] text-muted-foreground">Sin prendas todavía</span>
              )}
              {components.map((component, index) => (
                <div key={index} className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {component.name.trim() || `Prenda ${index + 1}`}
                  </span>
                  <SizeChips rows={component.variants} />
                </div>
              ))}
            </div>
          ) : (
            <SizeChips rows={variants} />
          )}
        </div>
      </div>

      <div className="border-t border-border pt-3">
        <p className="mb-1.5 text-xs font-bold text-muted-foreground">
          {missing.length > 0
            ? `Falta${missing.length === 1 ? "" : "n"} ${missing.length} ${missing.length === 1 ? "dato" : "datos"}`
            : "Todo listo para guardar"}
        </p>
        <ul className="flex flex-col gap-1">
          {items.map((item) => (
            <li
              key={item.key}
              className={cn(
                "flex items-center gap-1.5 text-[13px] font-semibold",
                item.ok ? "text-chip-green-fg" : "text-chip-amber-fg"
              )}
            >
              {item.ok ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              {item.label}
              <span className="sr-only">{item.ok ? " (listo)" : " (falta)"}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
