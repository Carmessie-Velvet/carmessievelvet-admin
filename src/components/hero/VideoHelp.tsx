"use client";

import { Check } from "lucide-react";
import { HERO_VIDEO_SPECS } from "@/lib/hero-video-validation";
import { DEVICE_LABEL } from "@/lib/escaparate-view";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const STEPS = [
  "La imagen de cada pantalla es obligatoria: es lo que se ve mientras el video carga y para quien no lo puede reproducir.",
  "El video es opcional, uno por pantalla. Se reproduce en bucle y sin sonido encima de la imagen.",
  "Se sube o se quita al instante, incluso con la portada activa. Al quitarlo, la imagen se queda.",
  "Si el archivo no cumple, el panel te dice exactamente qué corregir (por ejemplo: «Dura 22.4 s — el máximo es 15 s») y no lo sube.",
];

/** Lo que tiene que cumplir un video de portada o banner, para quien no sabe de formatos. */
export function VideoHelp({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Cómo se sube un video</DialogTitle>
          <DialogDescription>Pasos y requisitos del video de una portada o de un banner.</DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col gap-1.5">
          {STEPS.map((step) => (
            <li key={step} className="flex gap-2 text-[13px] leading-snug">
              <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              {step}
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/40 p-3">
          {(["desktop", "mobile"] as const).map((variant) => (
            <div key={variant}>
              <p className="text-[13px] font-bold">
                {DEVICE_LABEL[variant].name} · {DEVICE_LABEL[variant].ratio}
              </p>
              <p className="text-xs text-muted-foreground">{HERO_VIDEO_SPECS[variant].summary}</p>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button type="button" className="h-9 md:h-8" onClick={() => onOpenChange(false)}>
            Entendido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
