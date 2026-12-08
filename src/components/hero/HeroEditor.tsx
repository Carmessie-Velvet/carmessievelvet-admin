"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { heroService } from "@/services/hero-service";
import { ApiError } from "@/lib/api-client";
import { categorySlug, DEVICE_LABEL, heroMissing, heroNote, heroStatus, INTERNAL_PATH_PATTERN } from "@/lib/escaparate-view";
import type { ApiCategory } from "@/types/catalog";
import type { ApiHero, HeroImageVariant } from "@/types/hero";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusChip } from "@/components/ui/status-chip";
import { Pills } from "@/components/promos/Pills";
import { FIELD } from "@/components/promos/form-bits";
import { HeroPreview } from "@/components/hero/HeroPreview";
import { HeroMediaBlock, useHeroMedia } from "@/components/hero/HeroMedia";
import { cn } from "@/lib/utils";

const heroFormSchema = z
  .object({
    title: z.string().trim().max(160, "Máximo 160 caracteres"),
    content: z.string().trim(),
    buttonLabel: z.string().trim().max(60, "Máximo 60 caracteres"),
    buttonPath: z
      .string()
      .trim()
      .max(300, "Máximo 300 caracteres")
      .refine((v) => v === "" || INTERNAL_PATH_PATTERN.test(v), {
        message: 'Debe ser una ruta interna que empiece con "/" (no una URL completa)',
      }),
    showTitle: z.boolean(),
    showContent: z.boolean(),
    showButton: z.boolean(),
    sortOrder: z.number().int(),
  })
  .refine((data) => !data.showTitle || data.title !== "", {
    message: "Escribe la etiqueta o desactiva mostrarla",
    path: ["title"],
  })
  .refine((data) => !data.showContent || data.content !== "", {
    message: "Escribe el título o desactiva mostrarlo",
    path: ["content"],
  })
  .refine((data) => !data.showButton || (data.buttonLabel !== "" && data.buttonPath !== ""), {
    message: "El botón necesita texto y una ruta, o desactívalo",
    path: ["buttonLabel"],
  });

type HeroFormValues = z.infer<typeof heroFormSchema>;

function valuesFromHero(hero: ApiHero): HeroFormValues {
  return {
    title: hero.title ?? "",
    content: hero.content ?? "",
    buttonLabel: hero.buttonLabel ?? "",
    buttonPath: hero.buttonPath ?? "",
    showTitle: hero.showTitle,
    showContent: hero.showContent,
    showButton: hero.showButton,
    sortOrder: hero.sortOrder,
  };
}

interface HeroEditorProps {
  hero: ApiHero;
  categories: ApiCategory[];
  onChange: (hero: ApiHero) => void;
  onDeleted: () => void;
  /** Abre «Cómo se sube un video»; en teléfono vive aquí, junto a los videos. */
  onHelp: () => void;
}

const CHIP = "h-7 rounded-full border border-line bg-card px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-ring hover:text-foreground";

/**
 * El editor de una portada o de un banner (misma tabla en la API, `section`
 * `MAIN` o `BANNER`). A la izquierda la vista previa, en computadora o en
 * teléfono; en una portada el título, la etiqueta y el botón se escriben
 * directo sobre la imagen, con las mismas letras y colores que la tienda
 * (ver `HeroPreview`). A la derecha, las imágenes y videos de cada pantalla y
 * lo que se muestra encima. Las imágenes, los videos y activar o desactivar se
 * aplican al instante; el texto, lo que se muestra y el orden se guardan con
 * el botón de abajo.
 */
export function HeroEditor({ hero, categories, onChange, onDeleted, onHelp }: HeroEditorProps) {
  const isBanner = hero.section === "BANNER";
  const noun = isBanner ? "banner" : "portada";
  const { confirm } = useConfirmDialog();
  const media = useHeroMedia(hero, onChange);
  const [device, setDevice] = useState<HeroImageVariant>("desktop");
  const [togglingActive, setTogglingActive] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const form = useForm<HeroFormValues>({
    resolver: zodResolver(heroFormSchema),
    defaultValues: valuesFromHero(hero),
    values: valuesFromHero(hero),
  });

  const title = useWatch({ control: form.control, name: "title" });
  const content = useWatch({ control: form.control, name: "content" });
  const buttonLabel = useWatch({ control: form.control, name: "buttonLabel" });
  const buttonPath = useWatch({ control: form.control, name: "buttonPath" });
  const showTitle = useWatch({ control: form.control, name: "showTitle" });
  const showContent = useWatch({ control: form.control, name: "showContent" });
  const showButton = useWatch({ control: form.control, name: "showButton" });
  const sortOrder = useWatch({ control: form.control, name: "sortOrder" });
  const { isDirty, isSubmitting, errors } = form.formState;

  // El título grande se limita a 3 líneas (pedido de la clienta). El navegador ya
  // reflejó el cambio en el campo antes de que corra este manejador: si el valor
  // nuevo necesitara una 4.ª línea (`scrollHeight` mayor que lo visible), se
  // regresa el campo al último valor aceptado (se lee del formulario, no de lo
  // pintado: si se teclea más rápido que un repintado, lo pintado va atrasado)
  // y nunca llega al formulario.
  function handleContentChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const el = e.target;
    if (el.scrollHeight > el.clientHeight + 1) {
      el.value = form.getValues("content");
      return;
    }
    form.setValue("content", el.value, { shouldDirty: true });
  }

  async function onSubmit(values: HeroFormValues) {
    try {
      // Un banner solo tiene orden: la API rechaza texto y botón en sus filas.
      const updated = await heroService.updateHero(
        hero.id,
        isBanner
          ? { sortOrder: values.sortOrder }
          : {
              title: values.title || undefined,
              content: values.content || undefined,
              buttonLabel: values.buttonLabel || undefined,
              buttonPath: values.buttonPath || undefined,
              showTitle: values.showTitle,
              showContent: values.showContent,
              showButton: values.showButton,
              sortOrder: values.sortOrder,
            }
      );
      onChange(updated);
      toast.success(isBanner ? "Banner actualizado." : "Portada actualizada.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo guardar.");
    }
  }

  async function toggleActive() {
    setTogglingActive(true);
    try {
      onChange(await heroService.setHeroStatus(hero.id, !hero.active));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo actualizar el estado.");
    } finally {
      setTogglingActive(false);
    }
  }

  async function handleDelete() {
    const ok = await confirm({
      title: `¿Eliminar ${isBanner ? "este banner" : "esta portada"}?`,
      description: "Esta acción no se puede deshacer desde el admin.",
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;

    setDeleting(true);
    try {
      await heroService.deleteHero(hero.id);
      onDeleted();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo eliminar.");
      setDeleting(false);
    }
  }

  const missing = heroMissing(hero);
  const status = heroStatus(hero);
  const note = heroNote(hero);
  const categorySuggestions = categories.filter((c) => c.active).map((c) => ({ label: c.name, path: `/tienda?categoria=${categorySlug(c.name)}` }));
  const textError = errors.title?.message ?? errors.content?.message ?? errors.buttonLabel?.message;

  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5 md:px-4">
          <Pills
            label="Cómo se ve en"
            value={device}
            onChange={setDevice}
            options={[
              { value: "desktop", label: DEVICE_LABEL.desktop.name },
              { value: "mobile", label: DEVICE_LABEL.mobile.name },
            ]}
          />
          <div className="flex shrink-0 items-center gap-2">
            <StatusChip tone={status.tone} className="hidden px-2.5 py-0.5 text-xs sm:inline-flex">
              {status.label}
            </StatusChip>
            <Button
              type="button"
              variant={hero.active ? "outline" : "default"}
              className="h-9 px-3 text-[13px] md:h-8"
              disabled={togglingActive || (!hero.active && missing.length > 0)}
              title={!hero.active && missing.length > 0 ? "Necesita las dos imágenes (computadora y teléfono) para activarse" : undefined}
              onClick={toggleActive}
            >
              {togglingActive && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              {hero.active ? "Desactivar" : "Activar"}
            </Button>
          </div>
        </div>

        <div className="grid gap-4 p-3.5 md:p-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0">
            <HeroPreview
              device={device}
              section={hero.section}
              imageUrl={device === "desktop" ? hero.imageUrl : hero.imageMobileUrl}
              videoUrl={device === "desktop" ? hero.videoUrl : hero.videoMobileUrl}
              title={title}
              content={content}
              buttonLabel={buttonLabel}
              showTitle={showTitle}
              showContent={showContent}
              showButton={showButton}
              onTitleChange={(v) => form.setValue("title", v, { shouldDirty: true })}
              onContentChange={handleContentChange}
              onButtonLabelChange={(v) => form.setValue("buttonLabel", v, { shouldDirty: true })}
              onPickImage={() => media.pickImage(device)}
              uploading={media.busyImage === device}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              {isBanner ? (
                <>
                  <span className="font-semibold text-foreground">El banner es solo imagen o video, sin texto encima.</span> La tienda muestra solo el
                  primer banner activo, según el orden.
                </>
              ) : (
                <>
                  <span className="font-semibold text-foreground">Escribe directo sobre la imagen: así se verá.</span> Límites: etiqueta 1 línea, título 3
                  líneas, botón 1 línea. Varias portadas activas rotan en carrusel.
                </>
              )}
            </p>
            <p
              className={cn(
                "mt-1 text-[13px] font-semibold",
                note.tone === "ok" && "text-chip-green-fg",
                note.tone === "warn" && "text-chip-red-fg",
                note.tone === "plain" && "text-muted-foreground"
              )}
            >
              {note.text}
            </p>
            {textError && <p className="mt-1 text-xs text-destructive">{textError}</p>}

            {!isBanner && (
              <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
                <div className="flex flex-col gap-1.5">
                  <p className="text-[13px] font-bold">Qué se muestra encima</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {(
                      [
                        ["showTitle", "Etiqueta", showTitle],
                        ["showContent", "Título", showContent],
                        ["showButton", "Botón", showButton],
                      ] as const
                    ).map(([name, label, checked]) => (
                      <Label key={name} className="text-[13px] font-normal">
                        <Checkbox checked={checked} onCheckedChange={(v) => form.setValue(name, !!v, { shouldDirty: true })} />
                        {label}
                      </Label>
                    ))}
                  </div>
                </div>

                {showButton && (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="hero-button-path" className="text-[13px] font-bold">
                      A dónde lleva el botón
                    </Label>
                    <Input
                      id="hero-button-path"
                      className={FIELD}
                      value={buttonPath}
                      onChange={(e) => form.setValue("buttonPath", e.target.value, { shouldDirty: true })}
                      placeholder="/tienda"
                      autoComplete="off"
                    />
                    {errors.buttonPath ? (
                      <p className="text-xs text-destructive">{errors.buttonPath.message}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Una ruta de la tienda que empiece con «/», no una dirección completa.</p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" className={CHIP} onClick={() => form.setValue("buttonPath", "/tienda", { shouldDirty: true })}>
                        Toda la tienda
                      </button>
                      {categorySuggestions.map((s) => (
                        <button key={s.path} type="button" className={CHIP} onClick={() => form.setValue("buttonPath", s.path, { shouldDirty: true })}>
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
              <HeroMediaBlock hero={hero} variant="desktop" media={media} />
              <HeroMediaBlock hero={hero} variant="mobile" media={media} />
            </div>
            <button type="button" onClick={onHelp} className="-mt-1 self-start text-xs font-bold text-primary hover:underline md:hidden">
              Cómo se sube un video
            </button>

            <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
              <Label htmlFor="hero-sort-order" className="text-[13px] font-bold">
                Orden <span className="font-normal text-muted-foreground">(la 1 sale primero)</span>
              </Label>
              <Input
                id="hero-sort-order"
                type="number"
                min={0}
                inputMode="numeric"
                className={cn(FIELD, "w-16 text-center")}
                value={sortOrder}
                onChange={(e) => form.setValue("sortOrder", Number.isNaN(e.target.valueAsNumber) ? 0 : e.target.valueAsNumber, { shouldDirty: true })}
              />
            </div>
          </div>
        </div>
      </section>

      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex items-center justify-between gap-2 rounded-2xl border border-border bg-card/95 px-3.5 py-2.5 shadow-md backdrop-blur md:bottom-3 md:px-4">
        <Button
          type="button"
          variant="ghost"
          className="h-9 gap-1.5 px-2.5 text-[13px] text-muted-foreground md:h-8"
          disabled={deleting}
          onClick={handleDelete}
          aria-label={`Eliminar ${noun}`}
        >
          {deleting ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="size-3.5" aria-hidden="true" />}
          <span className="hidden sm:inline">Eliminar {noun}</span>
        </Button>
        <p className={cn("hidden min-w-0 flex-1 truncate text-center text-[13px] font-semibold md:block", isDirty ? "text-chip-amber-fg" : "text-muted-foreground")}>
          {isDirty ? "Hay cambios sin guardar" : "Todo guardado"}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="outline" className="h-9 px-3 text-[13px] md:h-8" disabled={!isDirty} onClick={() => form.reset(valuesFromHero(hero))}>
            Descartar
          </Button>
          <Button type="button" className="h-9 px-3 text-[13px] md:h-8" disabled={!isDirty || isSubmitting} onClick={form.handleSubmit(onSubmit)}>
            {isSubmitting ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </div>

      {media.dialogs}
    </div>
  );
}
