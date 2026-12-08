"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Loader2, Pencil } from "lucide-react";
import { StatusChip } from "@/components/ui/status-chip";
import { formatCurrency } from "@/lib/format-currency";
import {
  PRODUCT_STATE,
  productMeta,
  productState,
  sizeGroups,
  type ProductSales,
  type SizeGroup,
  type SizeOption,
} from "@/lib/product-view";
import type { ApiProduct } from "@/types/catalog";
import { cn } from "@/lib/utils";

/**
 * Un producto en la lista: foto, nombre, precio, qué tallas tiene y cuánto se
 * ha vendido. En teléfono es una fila (foto chica a la izquierda); en
 * pantalla ancha, una tarjeta con la foto arriba. «Agotar talla» abre las
 * tallas para tacharlas (o volver a habilitarlas) sin entrar a editar.
 */
export function ProductListCard({
  product,
  sales,
  canEdit,
  onToggleSize,
}: {
  product: ApiProduct;
  /** `undefined` si todavía no se cargan las órdenes (o no hay forma de saberlo). */
  sales?: ProductSales;
  canEdit: boolean;
  onToggleSize: (product: ApiProduct, group: SizeGroup, option: SizeOption) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const state = productState(product);
  const { label, tone } = PRODUCT_STATE[state];
  const dim = state === "inactive" || state === "soldOut";
  const groups = sizeGroups(product);
  const hasOptions = groups.some((g) => g.options.length > 0);

  async function toggle(group: SizeGroup, option: SizeOption) {
    setBusyKey(option.key);
    try {
      await onToggleSize(product, group, option);
    } finally {
      setBusyKey(null);
    }
  }

  const soldLine = sales
    ? `${sales.sold30} ${sales.sold30 === 1 ? "vendido" : "vendidos"} en 30 días${
        sales.toSew > 0 ? ` · ${sales.toSew} ${sales.toSew === 1 ? "pieza" : "piezas"} por coser` : ""
      }`
    : null;

  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex gap-3 p-3 md:flex-col md:gap-0 md:p-0">
        {/* Misma proporción (4/5) y mismo recorte (centrado) que la tarjeta de la tienda,
            para que la foto se vea aquí igual que ahí. */}
        <div
          className={cn(
            "relative aspect-[4/5] w-16 shrink-0 self-start overflow-hidden rounded-lg bg-muted md:w-full md:rounded-none",
            dim && "opacity-80 grayscale-[0.55]"
          )}
        >
          {product.images[0] && (
            // Las fotos reales pueden venir de cualquier host: <img> plano, no next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.images[0]} alt="" className="h-full w-full object-cover" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:p-3 md:pb-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 text-[13px] leading-snug font-bold md:truncate md:text-sm">{product.name}</h3>
            <span className="shrink-0 text-[13px] font-black tabular-nums md:text-sm">
              {formatCurrency(product.finalPrice)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {product.category.name} · SKU {product.sku}
          </p>
          <p className="text-xs leading-snug">{productMeta(product)}</p>
          {soldLine && <p className="text-xs leading-snug text-muted-foreground">{soldLine}</p>}
          <StatusChip tone={tone} className="mt-1 w-fit px-2 py-0.5 text-xs">
            {label}
          </StatusChip>
        </div>
      </div>

      <div className="mt-auto flex items-center gap-2 border-t border-border px-3 py-2">
        <Link
          href={`/productos/${product.sku}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-bold transition-colors hover:bg-muted md:h-8"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          Editar
        </Link>
        {canEdit && hasOptions && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[13px] font-bold text-primary transition-colors hover:bg-primary/5 md:h-8"
          >
            Agotar talla
            <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div className="flex flex-col gap-2 border-t border-border bg-muted/40 px-3 py-2.5">
          {groups.map((group) => (
            <div key={group.componentId ?? "p"} className="flex flex-col gap-1">
              {group.name && <p className="text-xs font-bold text-muted-foreground">{group.name}</p>}
              <div className="flex flex-wrap gap-1.5">
                {group.options.map((option) => {
                  const busy = busyKey === option.key;
                  const name = `${group.name ? `${group.name} ` : ""}talla ${option.size}${option.color ? ` ${option.color}` : ""}`;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={option.soldOut}
                      aria-label={`${name}, ${option.soldOut ? "agotada" : "disponible"}`}
                      disabled={busyKey !== null}
                      onClick={() => toggle(group, option)}
                      className={cn(
                        "inline-flex h-9 min-w-10 items-center justify-center gap-1 rounded-lg border px-2.5 text-[13px] font-extrabold transition-colors md:h-8",
                        option.soldOut
                          ? "border-chip-red-fg/40 bg-chip-red text-chip-red-fg line-through"
                          : "border-line bg-card hover:bg-muted",
                        busyKey !== null && !busy && "opacity-60"
                      )}
                    >
                      {busy && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
                      {option.size}
                      {option.color && <span className="text-[11px] font-semibold opacity-80">{option.color}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Tachada = agotada. Toca una talla para cambiarla al momento.</p>
        </div>
      )}
    </li>
  );
}
