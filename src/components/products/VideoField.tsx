"use client";

import { useRef } from "react";
import { Loader2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * El video opcional de un producto: una miniatura en 2:3 (el encuadre que
 * tiene en la ficha de la tienda) con lo que se pide del archivo y los
 * botones para subir, cambiar o quitar. Solo dibuja; quien lo usa valida el
 * archivo y decide si lo sube ya (editar) o lo deja pendiente (crear).
 */
export function VideoField({
  src,
  busy,
  onFile,
  onRemove,
}: {
  /** El video actual, si hay uno. */
  src: string | null;
  busy: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex items-start gap-3">
      <div className="relative aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-lg border border-border bg-muted md:w-[72px]">
        {src ? (
          <video src={src} muted loop playsInline autoPlay className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <Video className="size-5" aria-hidden="true" />
          </span>
        )}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-bold">
          Video <span className="font-normal text-muted-foreground">(opcional, uno)</span>
        </p>
        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
          MP4 (H.264 + AAC), máx. 10 s, hasta 1080p, ~2-4 Mbps. Subir uno nuevo reemplaza el anterior.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 text-[13px] md:h-8"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {src ? "Cambiar video" : "Subir video"}
          </Button>
          {src && (
            <Button
              type="button"
              variant="ghost"
              className="h-9 text-[13px] text-destructive hover:text-destructive md:h-8"
              disabled={busy}
              onClick={onRemove}
            >
              Quitar
            </Button>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="video/mp4"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
