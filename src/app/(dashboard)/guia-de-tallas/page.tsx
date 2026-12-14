"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { sizeGuideService } from "@/services/size-guide-service";
import { ApiError } from "@/lib/api-client";
import { GARMENTS, firstProblem, formFromGuide, payloadFromForm, type GuideForm } from "@/lib/size-guide";
import { SettingsHeader } from "@/components/settings/SettingsHeader";
import { SizeGuidePanel } from "@/components/settings/SizeGuidePanel";
import { Button } from "@/components/ui/button";

/**
 * Ajustes · Guía de tallas (2026-12). Las medidas en centímetros de corsets y
 * bustiers, faldas y pantalones. Son la fuente de verdad del asistente de
 * WhatsApp: lo que se guarda aquí es lo que contesta cuando una clienta
 * pregunta por medidas, desde su siguiente respuesta.
 */
export default function SizeGuidePage() {
  const router = useRouter();
  const [form, setForm] = useState<GuideForm | null>(null);
  const [original, setOriginal] = useState<GuideForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    sizeGuideService
      .getSizeGuide()
      .then((guide) => {
        if (cancelled) return;
        const loaded = formFromGuide(guide);
        setForm(loaded);
        setOriginal(loaded);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError("No se pudo cargar la guía de tallas.");
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(original), [form, original]);

  async function handleSave() {
    if (!form) return;
    const problem = firstProblem(form);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      const saved = formFromGuide(await sizeGuideService.updateSizeGuide(payloadFromForm(form)));
      setForm(saved);
      setOriginal(saved);
      toast.success("Guía de tallas guardada.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar la guía de tallas.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 md:gap-4">
      <SettingsHeader subtitle="Las medidas que el asistente de WhatsApp le da a las clientas." />

      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}

      {!form && !error && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {form && (
        <>
          <p className="px-0.5 text-[13px] leading-snug text-muted-foreground">
            Todas las medidas van en centímetros. Un set junta un corset o bustier con una falda o un pantalón, y cada prenda se mide con su propia tabla. Al guardar, el asistente usa los nuevos números desde su siguiente respuesta.
          </p>

          <div className="grid gap-3.5 md:gap-4 lg:grid-cols-3 lg:items-start">
            {GARMENTS.map(({ garment }) => (
              <SizeGuidePanel key={garment} garment={garment} form={form} onChange={setForm} />
            ))}
          </div>

          {isDirty && (
            <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-2.5 shadow-lg backdrop-blur md:bottom-3">
              <p className="text-[13px] font-bold">Tienes cambios sin guardar</p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="h-9 px-3 text-[13px] md:h-8" disabled={saving} onClick={() => setForm(original)}>
                  Descartar cambios
                </Button>
                <Button type="button" className="h-9 px-3 text-[13px] md:h-8" disabled={saving} onClick={() => void handleSave()}>
                  {saving ? "Guardando…" : "Guardar cambios"}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
