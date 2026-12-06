"use client";

import { useRef, useState } from "react";
import { Film, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { heroService } from "@/services/hero-service";
import { ApiError } from "@/lib/api-client";
import { validateHeroVideoFile } from "@/lib/hero-video-validation";
import { DEVICE_LABEL } from "@/lib/escaparate-view";
import type { ApiHero, HeroImageVariant } from "@/types/hero";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { HeroImageCropper } from "@/components/hero/HeroImageCropper";
import { cn } from "@/lib/utils";

const IMAGE_TYPES = "image/jpeg,image/png,image/webp";

/**
 * Todo lo que hace falta para subir las imágenes y los videos de una portada
 * o banner: los selectores de archivo, el recorte de la imagen (siempre pasa
 * por `HeroImageCropper`, así nunca falla por dimensiones) y la validación del
 * video antes de tocar la API. Cada acción se aplica al instante, sin botón de
 * guardar. Devuelve las acciones para los botones y `dialogs`, que hay que
 * pintar una sola vez en la pantalla (los `<input type="file">` ocultos y el
 * diálogo del recorte).
 */
export function useHeroMedia(hero: ApiHero, onChange: (hero: ApiHero) => void) {
  const { confirm } = useConfirmDialog();
  const imageInputs: Record<HeroImageVariant, React.RefObject<HTMLInputElement | null>> = {
    desktop: useRef<HTMLInputElement>(null),
    mobile: useRef<HTMLInputElement>(null),
  };
  const videoInputs: Record<HeroImageVariant, React.RefObject<HTMLInputElement | null>> = {
    desktop: useRef<HTMLInputElement>(null),
    mobile: useRef<HTMLInputElement>(null),
  };
  // Qué pantalla se está subiendo o quitando ahora mismo; `null` si ninguna.
  const [busyImage, setBusyImage] = useState<HeroImageVariant | null>(null);
  const [busyVideo, setBusyVideo] = useState<HeroImageVariant | null>(null);
  const [pendingCrop, setPendingCrop] = useState<{ file: File; variant: HeroImageVariant } | null>(null);
  // Un `key` nuevo por archivo elegido: el recorte empieza con zoom y posición limpios, incluso con el mismo archivo dos veces.
  const [cropSession, setCropSession] = useState(0);

  async function uploadCropped(file: File, variant: HeroImageVariant) {
    setPendingCrop(null);
    setBusyImage(variant);
    try {
      onChange(await heroService.uploadHeroImage(hero.id, file, variant));
      toast.success("Imagen actualizada.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo subir la imagen.");
    } finally {
      setBusyImage(null);
    }
  }

  async function uploadVideo(variant: HeroImageVariant, file: File) {
    setBusyVideo(variant);
    try {
      const result = await validateHeroVideoFile(file, variant);
      if (!result.ok) {
        toast.error(result.reason ?? "Video no válido.");
        return;
      }
      onChange(await heroService.uploadHeroVideo(hero.id, file, variant));
      toast.success("Video actualizado.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo subir el video.");
    } finally {
      setBusyVideo(null);
    }
  }

  async function removeVideo(variant: HeroImageVariant) {
    const ok = await confirm({
      title: `¿Quitar el video de ${DEVICE_LABEL[variant].name.toLowerCase()}?`,
      description: "La imagen de esta pantalla se queda y se verá sola, sin video.",
      confirmLabel: "Quitar video",
      destructive: true,
    });
    if (!ok) return;

    setBusyVideo(variant);
    try {
      onChange(await heroService.deleteHeroVideo(hero.id, variant));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo quitar el video.");
    } finally {
      setBusyVideo(null);
    }
  }

  const dialogs = (
    <>
      {(["desktop", "mobile"] as const).map((variant) => (
        <span key={variant} hidden>
          <input
            ref={imageInputs[variant]}
            type="file"
            accept={IMAGE_TYPES}
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setPendingCrop({ file, variant });
                setCropSession((n) => n + 1);
              }
              e.target.value = "";
            }}
          />
          <input
            ref={videoInputs[variant]}
            type="file"
            accept="video/mp4"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void uploadVideo(variant, file);
              e.target.value = "";
            }}
          />
        </span>
      ))}
      <HeroImageCropper
        key={cropSession}
        file={pendingCrop?.file ?? null}
        variant={pendingCrop?.variant ?? "desktop"}
        onCancel={() => setPendingCrop(null)}
        onConfirm={(file) => void uploadCropped(file, pendingCrop?.variant ?? "desktop")}
      />
    </>
  );

  return {
    busyImage,
    busyVideo,
    pickImage: (variant: HeroImageVariant) => imageInputs[variant].current?.click(),
    pickVideo: (variant: HeroImageVariant) => videoInputs[variant].current?.click(),
    removeVideo,
    dialogs,
  };
}

export type HeroMedia = ReturnType<typeof useHeroMedia>;

const BLOCKS: Record<
  HeroImageVariant,
  { thumb: string; imageUrl: "imageUrl" | "imageMobileUrl"; videoUrl: "videoUrl" | "videoMobileUrl" }
> = {
  desktop: { thumb: "aspect-video w-16", imageUrl: "imageUrl", videoUrl: "videoUrl" },
  mobile: { thumb: "aspect-[4/5] w-11", imageUrl: "imageMobileUrl", videoUrl: "videoMobileUrl" },
};

/**
 * La imagen (obligatoria) y el video (opcional) de una pantalla, juntos y
 * chiquitos: una miniatura con su estado, el botón de subir o cambiar, y
 * debajo el video con su propio botón. Si falta la imagen se ve en rojo, con
 * un aviso: sin las dos imágenes la portada no se puede activar.
 */
export function HeroMediaBlock({
  hero,
  variant,
  media,
  className,
}: {
  hero: ApiHero;
  variant: HeroImageVariant;
  media: HeroMedia;
  className?: string;
}) {
  const block = BLOCKS[variant];
  const image = hero[block.imageUrl];
  const video = hero[block.videoUrl];
  const uploadingImage = media.busyImage === variant;
  const workingVideo = media.busyVideo === variant;
  const anyVideoBusy = media.busyVideo !== null;
  const device = DEVICE_LABEL[variant];

  return (
    <div className={cn("rounded-xl border border-border bg-muted/40 p-2.5", className)}>
      <div className="flex items-center gap-2.5">
        <div
          className={cn(
            "relative shrink-0 overflow-hidden rounded-md",
            block.thumb,
            image ? "bg-[#2a1f1c]" : "border border-dashed border-chip-red-fg/50 bg-chip-red"
          )}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-chip-red-fg">Falta</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-tight font-bold">
            {device.name} · {device.ratio}
          </p>
          <p className={cn("text-xs leading-snug", image ? "text-muted-foreground" : "font-semibold text-chip-red-fg")}>
            {image ? "Imagen · obligatoria" : "Falta la imagen · obligatoria"}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-1.5 px-2.5 text-[13px] md:h-8"
          disabled={uploadingImage}
          onClick={() => media.pickImage(variant)}
          aria-label={`${image ? "Cambiar" : "Subir"} la imagen ${device.of}`}
        >
          {uploadingImage && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          {image ? "Cambiar" : "Subir"}
        </Button>
      </div>

      <div className="mt-2 border-t border-border pt-2">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[13px] font-bold">
            <Film className="size-3.5 text-muted-foreground" aria-hidden="true" />
            Video · opcional
          </p>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-1.5 px-2.5 text-[13px] md:h-8"
              disabled={anyVideoBusy}
              onClick={() => media.pickVideo(variant)}
              aria-label={`${video ? "Cambiar" : "Subir"} el video ${device.of}`}
            >
              {workingVideo && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              {video ? "Cambiar" : "Subir"}
            </Button>
            {video && (
              <Button
                type="button"
                variant="ghost"
                className="h-9 px-2 text-[13px] text-muted-foreground md:h-8"
                disabled={anyVideoBusy}
                onClick={() => void media.removeVideo(variant)}
                aria-label={`Quitar el video ${device.of}`}
              >
                Quitar
              </Button>
            )}
          </div>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {video ? "Subido: se reproduce en bucle encima de la imagen." : "Sin video: se ve la imagen."}
        </p>
      </div>
    </div>
  );
}

/** El botón que abre la ayuda de los videos (ver `VideoHelp`). */
export function VideoHelpButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="outline" className="h-9 gap-1.5 px-3 text-[13px] md:h-8" onClick={onClick}>
      <Info className="size-3.5" aria-hidden="true" />
      Cómo se sube un video
    </Button>
  );
}
