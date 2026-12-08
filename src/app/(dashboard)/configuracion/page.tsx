"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { settingsService } from "@/services/settings-service";
import { ApiError } from "@/lib/api-client";
import {
  DAYS,
  FULLY_OPEN,
  closedDayCount,
  nextOpeningLabel,
  openDaysPhrase,
  scheduleFromView,
  viewFromSchedule,
  weekSummary,
  type DayView,
} from "@/lib/store-hours";
import { SettingsHeader } from "@/components/settings/SettingsHeader";
import { DayScheduleRow } from "@/components/settings/DayScheduleRow";
import { StoreIdentityPanel } from "@/components/settings/StoreIdentityPanel";
import { ClosedStorePreview } from "@/components/settings/ClosedStorePreview";
import { Panel } from "@/components/today/panels";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApiAppSettings, ApiStoreStatus, ClosedDaySchedule } from "@/types/settings";
import { cn } from "@/lib/utils";
import { TransferSettingsCard } from "@/components/settings/TransferSettingsCard";

type Views = Record<number, DayView>;

function viewsFromSettings(settings: ApiAppSettings): Views {
  const views: Views = {};
  for (let d = 0; d <= 6; d++) views[d] = viewFromSchedule(settings.closedDays.find((s) => s.day === d));
  return views;
}

/**
 * Ajustes · Tienda y horario (rediseño 2026-12): cómo está la tienda ahora
 * mismo, qué días y a qué horas recibe pedidos, y el nombre y logo que salen en
 * los correos. A la izquierda el horario; a la derecha, lo que ve la compradora
 * cuando está cerrada y el nombre y logo.
 */
export default function SettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<ApiAppSettings | null>(null);
  const [status, setStatus] = useState<ApiStoreStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [views, setViews] = useState<Views>({});
  const [original, setOriginal] = useState<Views>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.all([settingsService.getAppSettings(), settingsService.getStoreStatus()])
      .then(([loadedSettings, loadedStatus]) => {
        if (cancelled) return;
        const loadedViews = viewsFromSettings(loadedSettings);
        setSettings(loadedSettings);
        setStatus(loadedStatus);
        setViews(loadedViews);
        setOriginal(loadedViews);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError("No se pudo cargar la configuración.");
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  const isDirty = useMemo(() => JSON.stringify(views) !== JSON.stringify(original), [views, original]);
  const allClosed = closedDayCount(views) === 7;

  async function handleSave() {
    if (!settings) return;
    const closedDays: ClosedDaySchedule[] = [];
    for (const day of DAYS) {
      const view = views[day.value] ?? FULLY_OPEN;
      const previous = settings.closedDays.find((s) => s.day === day.value);
      // Un día que no se tocó se manda tal cual lo guardó la API, aunque sea un cierre a media tarde que esta pantalla no sabe armar.
      if (JSON.stringify(view) === JSON.stringify(original[day.value])) {
        if (previous) closedDays.push(previous);
        continue;
      }
      const schedule = scheduleFromView(day.value, view);
      if (schedule === null) {
        toast.error(`${day.label}: solo se puede limitar la hora de apertura o la de cierre en un mismo día, no las dos.`);
        return;
      }
      if (schedule) closedDays.push(schedule);
    }
    if (closedDays.length === 7) {
      toast.error("No puedes cerrar los 7 días de la semana.");
      return;
    }

    setSaving(true);
    try {
      const updated = await settingsService.updateAppSettings({ closedDays });
      const updatedViews = viewsFromSettings(updated);
      setSettings(updated);
      setViews(updatedViews);
      setOriginal(updatedViews);
      setStatus(await settingsService.getStoreStatus());
      toast.success("Horario guardado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar el horario.");
    } finally {
      setSaving(false);
    }
  }

  const opening = status ? nextOpeningLabel(status) : null;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 md:gap-4">
      <SettingsHeader subtitle="Cuándo recibe pedidos la tienda y cómo se llama en los correos." />

      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}

      {!settings && !error && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {settings && status && (
        <>
          <Card className="flex-row items-center gap-3 px-4 py-3 md:px-5">
            <span
              className={cn("size-2.5 shrink-0 rounded-full", status.open ? "bg-chip-green-fg" : "bg-chip-red-fg")}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug font-black">
                {status.open ? "Abierta ahora" : "Cerrada por ahora"} <span className="font-bold text-muted-foreground">({status.todayLabel})</span>
              </p>
              {!status.open && (opening || status.opensIn) && (
                <p className="text-[13px] leading-snug text-muted-foreground">
                  {[opening, status.opensIn && `en ${status.opensIn.human}`].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
            <p className="max-w-56 text-right text-xs leading-snug text-muted-foreground max-md:hidden">
              Así está la tienda en este momento, con el horario guardado.
            </p>
          </Card>

          <div className="grid gap-3.5 md:gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
            <div className="flex min-w-0 flex-col gap-3.5 md:gap-4">
              <Panel title="¿Cuándo se reciben pedidos?" subtitle={weekSummary(views)}>
                <ul className="flex flex-col gap-2 md:gap-0 md:divide-y md:divide-line">
                  {DAYS.map((day) => (
                    <DayScheduleRow
                      key={day.value}
                      label={day.label}
                      view={views[day.value] ?? FULLY_OPEN}
                      onChange={(view) => setViews((prev) => ({ ...prev, [day.value]: view }))}
                    />
                  ))}
                </ul>

                {allClosed && (
                  <p className="rounded-lg bg-chip-red px-3 py-2 text-[13px] font-bold text-chip-red-fg" role="alert">
                    No puedes cerrar los 7 días: la tienda dejaría de vender.
                  </p>
                )}
                {!isDirty && !allClosed && <p className="text-xs text-muted-foreground">Horario guardado.</p>}
              </Panel>

              {isDirty && (
                <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 px-4 py-2.5 shadow-lg backdrop-blur md:bottom-3">
                  <p className="text-[13px] font-bold">Tienes cambios sin guardar</p>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="h-9 px-3 text-[13px] md:h-8" disabled={saving} onClick={() => setViews(original)}>
                      Descartar cambios
                    </Button>
                    <Button type="button" className="h-9 px-3 text-[13px] md:h-8" disabled={saving || allClosed} onClick={() => void handleSave()}>
                      {saving ? "Guardando…" : "Guardar cambios"}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-3.5 md:gap-4">
              <ClosedStorePreview openDays={openDaysPhrase(views)} />
              <StoreIdentityPanel settings={settings} onChange={setSettings} />
            </div>
          </div>
        </>
      )}
      <TransferSettingsCard />
    </div>
  );
}
