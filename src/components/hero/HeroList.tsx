"use client";

import { useEffect, useRef } from "react";
import { Loader2, Plus } from "lucide-react";
import { heroName, heroStatus } from "@/lib/escaparate-view";
import type { ApiHero } from "@/types/hero";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const DOT: Record<string, string> = {
  green: "bg-chip-green-fg",
  amber: "bg-chip-amber-fg",
  neutral: "bg-muted-foreground/50",
};

/**
 * Las portadas (o banners) que ya hay, para escoger cuál editar. En pantalla
 * ancha es una columna a la izquierda del editor; en teléfono, una tira que se
 * desliza de lado. Cada pieza muestra su miniatura, su nombre y si está activa;
 * el último botón crea una nueva.
 */
export function HeroList({
  heroes,
  selectedId,
  onSelect,
  onCreate,
  creating,
  newLabel,
}: {
  heroes: ApiHero[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  creating: boolean;
  newLabel: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);

  // En teléfono la lista se desliza de lado: la pieza elegida (o la recién creada) se trae a la vista.
  useEffect(() => {
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [selectedId, heroes.length]);

  return (
    <ul ref={listRef} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
      {heroes.map((hero, index) => {
        const status = heroStatus(hero);
        const on = hero.id === selectedId;
        return (
          <li key={hero.id} className="w-52 shrink-0 lg:w-auto">
            <button
              type="button"
              onClick={() => onSelect(hero.id)}
              aria-current={on}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl border bg-card p-2 text-left transition-colors",
                on ? "border-primary ring-1 ring-primary" : "border-border hover:border-ring"
              )}
            >
              <span className="relative aspect-video w-16 shrink-0 overflow-hidden rounded-md bg-muted">
                {hero.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={hero.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] leading-tight font-bold">{heroName(hero, index + 1)}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className={cn("size-1.5 shrink-0 rounded-full", DOT[status.tone])} aria-hidden="true" />
                  <span className="truncate">
                    {status.label} · orden {hero.sortOrder}
                  </span>
                </span>
              </span>
            </button>
          </li>
        );
      })}
      <li className="shrink-0 lg:w-auto">
        <Button
          type="button"
          variant="outline"
          className="h-[3.25rem] w-full gap-1.5 border-dashed px-3 text-[13px] lg:h-9"
          disabled={creating}
          onClick={onCreate}
        >
          {creating ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
          {newLabel}
        </Button>
      </li>
    </ul>
  );
}
