"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import type { PromoStatus } from "@/lib/promo-view";
import { cn } from "@/lib/utils";

/**
 * Un cupón o un descuento en la lista: el valor grande a la izquierda, el
 * nombre con su nota y cuánto se ha usado en medio, y el estado a la
 * derecha. Las acciones van a la derecha en pantalla ancha (editar y
 * eliminar solo con ícono) y en una segunda línea, con texto, en teléfono.
 * Eliminar pide una segunda confirmación ahí mismo.
 */
export function PromoRow({
  value,
  title,
  note,
  meta,
  status,
  enabled,
  busy,
  editing,
  confirmingDelete,
  onToggle,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  value: string;
  title: string;
  /** La nota del equipo (descripción), si hay. */
  note?: string | null;
  meta: string;
  status: PromoStatus;
  enabled: boolean;
  busy: boolean;
  /** Esta fila es la que se está editando en el formulario. */
  editing: boolean;
  confirmingDelete: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const dim = status.tone === "neutral";

  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(3.25rem,auto)_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl border bg-card px-3.5 py-3 md:grid-cols-[minmax(3.5rem,auto)_minmax(0,1fr)_auto_auto] md:px-4",
        editing ? "border-primary ring-1 ring-primary" : "border-border"
      )}
    >
      <span
        className={cn(
          "text-xl font-black tracking-tight tabular-nums md:text-[22px]",
          dim ? "text-muted-foreground" : "text-primary"
        )}
      >
        {value}
      </span>

      <div className="min-w-0">
        <p className="truncate text-sm font-black">
          {title}
          {note && <span className="ml-1.5 hidden text-[13px] font-normal text-muted-foreground md:inline">· {note}</span>}
        </p>
        {/* En teléfono la nota baja a esta línea y todo se lee completo; en pantalla ancha se corta con «…». */}
        <p className="text-xs text-muted-foreground md:truncate">
          {note && <span className="md:hidden">{note} · </span>}
          {meta}
        </p>
      </div>

      <StatusChip tone={status.tone} className="px-2.5 py-0.5 text-xs">
        {status.label}
      </StatusChip>

      <div className="col-span-3 flex items-center gap-1.5 border-t border-border pt-2 md:col-span-1 md:border-t-0 md:pt-0">
        {confirmingDelete ? (
          <>
            <Button type="button" variant="destructive" className="h-9 px-3 text-[13px] font-bold md:h-8" disabled={busy} onClick={onDelete}>
              ¿Seguro? Eliminar
            </Button>
            <Button type="button" variant="ghost" className="h-9 px-3 text-[13px] md:h-8" onClick={onCancelDelete}>
              No
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" className="h-9 px-3 text-[13px] md:h-8" disabled={busy} onClick={onToggle}>
              {enabled ? "Deshabilitar" : "Habilitar"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 gap-1.5 px-2.5 text-[13px] md:size-8 md:px-0"
              onClick={onEdit}
              aria-label={`Editar ${title}`}
              title="Editar"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              <span className="md:sr-only">Editar</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 gap-1.5 px-2.5 text-[13px] md:size-8 md:px-0"
              disabled={busy}
              onClick={onAskDelete}
              aria-label={`Eliminar ${title}`}
              title="Eliminar"
            >
              <Trash2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span className="md:sr-only">Eliminar</span>
            </Button>
          </>
        )}
      </div>
    </li>
  );
}
