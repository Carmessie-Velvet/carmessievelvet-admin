"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PhotoItem {
  key: string;
  src: string;
}

/**
 * La tira de fotos de un producto: la primera es la portada, cada una se
 * puede quitar o mover, y al final va el cuadro para agregar más. Cada foto
 * se recorta en 2:3 — el mismo encuadre que tiene en la ficha de la tienda
 * (`IMAGE_RATIO` en `ProductGallery.tsx` de `carmessievelvet-web`), para ver
 * al elegirlas cómo se van a ver de verdad.
 *
 * Solo dibuja: «Nuevo producto» la llena con archivos pendientes
 * (`ImageUploader`) y «Editar» con las fotos ya guardadas, que se cambian en
 * el momento contra la API (`ExistingImagesManager`).
 */
export function PhotoGrid({
  photos,
  busyKey = null,
  adding = false,
  disabled = false,
  onAddFiles,
  onRemove,
  onMove,
}: {
  photos: PhotoItem[];
  /** La foto sobre la que hay una acción en curso (se cubre con un indicador). */
  busyKey?: string | null;
  /** Se están subiendo fotos nuevas. */
  adding?: boolean;
  /** Bloquea todas las acciones mientras algo está en curso. */
  disabled?: boolean;
  onAddFiles: (files: File[]) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const images = Array.from(list).filter((file) => file.type.startsWith("image/"));
    if (images.length > 0) onAddFiles(images);
  }

  const tool =
    "flex size-6 items-center justify-center rounded-full bg-background/90 text-foreground shadow-sm transition-colors hover:bg-background disabled:pointer-events-none disabled:opacity-40";

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
      {photos.map((photo, index) => (
        <div
          key={photo.key}
          className="relative aspect-[2/3] overflow-hidden rounded-lg border border-border bg-muted"
        >
          {photo.src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.src} alt={`Foto ${index + 1}`} className="size-full object-cover" />
          )}

          {index === 0 && (
            <span className="absolute bottom-1 left-1 rounded bg-primary px-1.5 py-0.5 text-[10px] leading-none font-bold text-primary-foreground">
              Portada
            </span>
          )}

          {busyKey === photo.key ? (
            <div className="absolute inset-0 flex items-center justify-center bg-background/70">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRemove(index)}
                aria-label={`Quitar la foto ${index + 1}`}
                className={cn(tool, "absolute top-1 right-1")}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
              {photos.length > 1 && (
                <div className="absolute top-1 left-1 flex gap-1">
                  <button
                    type="button"
                    disabled={disabled || index === 0}
                    onClick={() => onMove(index, -1)}
                    aria-label={`Mover la foto ${index + 1} a la izquierda`}
                    className={tool}
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || index === photos.length - 1}
                    onClick={() => onMove(index, 1)}
                    aria-label={`Mover la foto ${index + 1} a la derecha`}
                    className={tool}
                  >
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ))}

      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex aspect-[2/3] flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-50",
          isDragging ? "border-primary bg-muted text-primary" : "border-line"
        )}
      >
        {adding ? (
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        ) : (
          <>
            <ImagePlus className="size-5" aria-hidden="true" />
            <span className="text-center text-[11px] leading-tight font-semibold">Agregar fotos</span>
          </>
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
