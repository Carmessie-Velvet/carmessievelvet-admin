"use client";

import { ImagePlus, Loader2 } from "lucide-react";
import { DEVICE_LABEL } from "@/lib/escaparate-view";
import type { HeroImageVariant, HeroSection } from "@/types/hero";
import { cn } from "@/lib/utils";

/**
 * Los tamaños de letra de la vista previa. La tienda usa tamaños fijos en
 * píxeles pensados para una pantalla de verdad (1512 px de ancho en una
 * computadora, 390 px en un teléfono); el recuadro del panel es mucho más
 * angosto, así que cada medida se calcula como fracción del ancho del propio
 * recuadro (`cqw`, con un mínimo y un máximo) y el texto se ve con la misma
 * proporción que en la tienda. Si el texto cambia de tamaño en la tienda, se
 * ajusta aquí.
 */
const LOOK: Record<
  HeroImageVariant,
  { frame: string; pad: string; copy: string; label: string; title: string; titleGap: string; buttonGap: string; button: string }
> = {
  desktop: {
    frame: "aspect-[16/10] w-full",
    pad: "px-[clamp(16px,2.65cqw,40px)] pb-[clamp(24px,4.2cqw,64px)]",
    // La tienda envuelve el texto a un ancho fijo (448 px) sin importar la pantalla; aquí es la misma fracción del recuadro.
    copy: "max-w-[clamp(160px,29.63cqw,448px)]",
    label: "text-[clamp(9px,0.79cqw,13px)]",
    title: "text-[clamp(22px,3.97cqw,68px)]",
    titleGap: "mt-[clamp(6px,0.79cqw,12px)]",
    buttonGap: "mt-[clamp(12px,1.85cqw,28px)]",
    button: "px-[clamp(10px,1.59cqw,24px)] py-[clamp(5px,0.79cqw,12px)] text-[clamp(9px,0.79cqw,13px)]",
  },
  mobile: {
    frame: "mx-auto aspect-[4/5] w-full max-w-[17rem]",
    pad: "px-[6.15cqw] pb-[12.3cqw]",
    copy: "max-w-full",
    label: "text-[clamp(7px,3.08cqw,13px)]",
    title: "text-[clamp(18px,10.77cqw,46px)]",
    titleGap: "mt-[3.08cqw]",
    buttonGap: "mt-[7.2cqw]",
    button: "px-[7cqw] py-[3.6cqw] text-[clamp(7px,3.08cqw,13px)]",
  },
};

export interface HeroPreviewProps {
  device: HeroImageVariant;
  section: HeroSection;
  imageUrl: string | null;
  videoUrl: string | null;
  title: string;
  content: string;
  buttonLabel: string;
  showTitle: boolean;
  showContent: boolean;
  showButton: boolean;
  onTitleChange: (value: string) => void;
  onContentChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onButtonLabelChange: (value: string) => void;
  /** Abre el selector de imagen de esta pantalla. */
  onPickImage: () => void;
  uploading: boolean;
}

/**
 * La vista previa de una portada o un banner, en computadora o en teléfono.
 * En una portada el texto se escribe directo sobre la imagen (campos de
 * verdad colocados donde los pone la tienda): lo que se ve al escribir es lo
 * que verá quien entre. Un banner es solo imagen o video, sin texto encima.
 */
export function HeroPreview({
  device,
  section,
  imageUrl,
  videoUrl,
  title,
  content,
  buttonLabel,
  showTitle,
  showContent,
  showButton,
  onTitleChange,
  onContentChange,
  onButtonLabelChange,
  onPickImage,
  uploading,
}: HeroPreviewProps) {
  const look = LOOK[device];
  const isHero = section === "MAIN";

  return (
    <div className={cn("relative overflow-hidden rounded-xl bg-[#2a1f1c] [container-type:inline-size]", look.frame)}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className={cn("absolute inset-0 h-full w-full object-cover", isHero && "opacity-90")} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-[13px] text-white/60">
          Falta la imagen {DEVICE_LABEL[device].of}: súbela para ver cómo queda.
        </div>
      )}
      {/* Con video, la tienda lo reproduce encima de la imagen: la vista previa también. */}
      {videoUrl && (
        <video
          key={videoUrl}
          src={videoUrl}
          poster={imageUrl ?? undefined}
          autoPlay
          muted
          loop
          playsInline
          className={cn("absolute inset-0 h-full w-full object-cover", isHero && "opacity-90")}
        />
      )}

      {isHero && (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-[#2a1f1c]/70 via-[#2a1f1c]/10 to-transparent" />
          <div className="absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-[#2a1f1c]/70 via-[#2a1f1c]/25 to-transparent" />
        </>
      )}

      <button
        type="button"
        onClick={onPickImage}
        disabled={uploading}
        aria-label={imageUrl ? `Cambiar la imagen ${DEVICE_LABEL[device].of}` : `Subir la imagen ${DEVICE_LABEL[device].of}`}
        title={imageUrl ? "Cambiar imagen" : "Subir imagen"}
        className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-[#fffdfb]/90 text-[#2a1f1c] shadow-sm transition-opacity hover:bg-[#fffdfb] disabled:pointer-events-none disabled:opacity-60"
      >
        {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
      </button>

      {isHero && (
        <div className={cn("absolute inset-x-0 bottom-0", look.pad)}>
          <div className={look.copy}>
            {showTitle && (
              <input
                value={title}
                onChange={(e) => onTitleChange(e.target.value)}
                placeholder="NUEVA COLECCIÓN"
                maxLength={160}
                aria-label="Etiqueta pequeña sobre el título"
                className={cn(
                  "w-full bg-transparent font-medium tracking-[0.3em] text-[#f8f3ec]/80 uppercase outline-none placeholder:text-white/40",
                  look.label
                )}
              />
            )}
            {showContent && (
              <textarea
                value={content}
                onChange={onContentChange}
                placeholder="Vestir con la textura de lo memorable."
                rows={3}
                aria-label="Título grande"
                className={cn(
                  "w-full resize-none overflow-hidden bg-transparent leading-[1.05] font-black tracking-tight text-[#f8f3ec] outline-none placeholder:text-white/30",
                  look.title,
                  look.titleGap
                )}
              />
            )}
          </div>
          {showButton && (
            <div className={look.buttonGap}>
              <input
                value={buttonLabel}
                onChange={(e) => onButtonLabelChange(e.target.value)}
                placeholder="VER COLECCIÓN"
                maxLength={60}
                aria-label="Texto del botón"
                className={cn(
                  "inline-block max-w-full border border-[#fffdfb]/80 bg-transparent font-medium tracking-[0.18em] text-[#fffdfb] uppercase outline-none placeholder:text-white/50",
                  look.button
                )}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
