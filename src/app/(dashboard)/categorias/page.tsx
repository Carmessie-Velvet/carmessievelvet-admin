"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Loader2, Pencil, Trash2 } from "lucide-react";
import { catalogService } from "@/services/catalog-service";
import { ApiError } from "@/lib/api-client";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Panel } from "@/components/today/panels";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusChip } from "@/components/ui/status-chip";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import type { ApiCategory, CategoryType } from "@/types/catalog";
import { cn } from "@/lib/utils";

const TYPE_LABEL: Record<CategoryType, string> = {
  SIMPLE: "Prenda suelta",
  SET: "Set de varias prendas",
};

const DESCRIPTION_MAX = 200;

const categoryFormSchema = z.object({
  name: z.string().trim().min(1, "Escribe el nombre de la categoría"),
  description: z.string().max(DESCRIPTION_MAX, `Máximo ${DESCRIPTION_MAX} letras`),
  type: z.enum(["SIMPLE", "SET"]),
  active: z.boolean(),
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

const emptyValues: CategoryFormValues = {
  name: "",
  description: "",
  type: "SIMPLE",
  active: true,
};

function productsLabel(count: number): string {
  return `${count} ${count === 1 ? "producto" : "productos"}`;
}

export default function CategoriesPage() {
  const router = useRouter();
  const { confirm } = useConfirmDialog();
  const formRef = useRef<HTMLDivElement>(null);
  const [categories, setCategories] = useState<ApiCategory[] | null>(null);
  /** Cuántos productos tiene cada categoría; `null` mientras llega (o si no se pudo saber). */
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: emptyValues,
  });
  const description = useWatch({ control: form.control, name: "description" });

  useEffect(() => {
    let cancelled = false;

    catalogService
      .getCategories()
      .then((data) => {
        if (!cancelled) setCategories(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError("No se pudieron cargar las categorías.");
      });

    // Los productos de cada categoría deciden si se puede eliminar o cambiar de tipo. Si no
    // llegan, no se bloquea nada por adelantado: la API igual rechaza lo que no se puede.
    catalogService
      .getProducts("all")
      .then((products) => {
        if (cancelled) return;
        const next: Record<string, number> = {};
        for (const product of products) next[product.category.id] = (next[product.category.id] ?? 0) + 1;
        setCounts(next);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [router]);

  const editing = categories?.find((c) => c.id === editingId) ?? null;
  const editingCount = editing && counts ? (counts[editing.id] ?? 0) : 0;
  const typeLocked = editingCount > 0;

  function startEdit(category: ApiCategory) {
    setEditingId(category.id);
    form.reset({
      name: category.name,
      description: category.description ?? "",
      type: category.type,
      active: category.active,
    });
    // En teléfono el formulario queda debajo de la lista: llevarlo a la vista.
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function cancelEdit() {
    setEditingId(null);
    form.reset(emptyValues);
  }

  async function onSubmit(values: CategoryFormValues) {
    const payload = {
      name: values.name,
      description: values.description || undefined,
      type: values.type,
      active: values.active,
    };

    try {
      if (editingId) {
        const updated = await catalogService.updateCategory(editingId, payload);
        setCategories((prev) => prev?.map((c) => (c.id === editingId ? updated : c)) ?? prev);
        toast.success("Categoría actualizada.");
      } else {
        const created = await catalogService.createCategory(payload);
        setCategories((prev) => (prev ? [...prev, created] : [created]));
        toast.success(`Categoría "${created.name}" creada.`);
      }
      cancelEdit();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar la categoría.");
    }
  }

  async function handleDelete(category: ApiCategory) {
    const ok = await confirm({
      title: `¿Eliminar la categoría "${category.name}"?`,
      description: "No se puede deshacer.",
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;

    setBusyId(category.id);
    try {
      await catalogService.deleteCategory(category.id);
      setCategories((prev) => prev?.filter((c) => c.id !== category.id) ?? prev);
      toast.success("Categoría eliminada.");
      if (editingId === category.id) cancelEdit();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo eliminar la categoría.");
    } finally {
      setBusyId(null);
    }
  }

  const anyBlocked = categories?.some((c) => (counts?.[c.id] ?? 0) > 0) ?? false;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-3.5 md:gap-4">
      <div className="flex flex-col gap-1.5">
        <Link
          href="/productos"
          className="inline-flex w-fit items-center gap-1 text-[13px] font-bold text-primary hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Productos
        </Link>
        <PageHeader
          title="Categorías"
          subtitle="La categoría decide si un producto es una prenda suelta o un set de varias prendas."
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-chip-red-fg/20 bg-chip-red px-4 py-3 text-[13px] font-semibold text-chip-red-fg"
        >
          {error}
        </div>
      )}

      <div className="grid gap-3.5 md:gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-2">
          {!categories && !error && (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" aria-label="Cargando categorías" />
            </div>
          )}

          {categories && categories.length === 0 && (
            <div className="rounded-2xl border border-dashed border-line py-10 text-center text-[13px] text-muted-foreground">
              Todavía no hay categorías. Crea la primera para poder dar de alta productos.
            </div>
          )}

          {categories?.map((category) => {
            const count = counts ? (counts[category.id] ?? 0) : null;
            const blocked = (count ?? 0) > 0;
            const isEditing = editingId === category.id;
            return (
              <Card
                key={category.id}
                className={cn(
                  "flex-row flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 md:px-5",
                  isEditing && "ring-2 ring-primary/40"
                )}
              >
                <div className="min-w-0 flex-1 basis-56">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-[15px] leading-snug font-black">{category.name}</h2>
                    <StatusChip tone="plum" className="px-2.5 py-0.5 text-xs">
                      {category.type === "SET" ? "Set" : "Prenda suelta"}
                    </StatusChip>
                    <StatusChip tone={category.active ? "green" : "neutral"} className="px-2.5 py-0.5 text-xs">
                      {category.active ? "Activa" : "Inactiva"}
                    </StatusChip>
                  </div>
                  {category.description && (
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{category.description}</p>
                  )}
                  {count !== null && (
                    <p className="mt-0.5 text-xs font-semibold text-muted-foreground">{productsLabel(count)}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 gap-1.5 text-[13px] md:h-8"
                    onClick={() => startEdit(category)}
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Editar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      "h-9 gap-1.5 text-[13px] md:h-8",
                      blocked ? "text-muted-foreground" : "text-destructive hover:text-destructive"
                    )}
                    disabled={busyId === category.id || blocked}
                    title={blocked ? "No se puede eliminar mientras tenga productos." : undefined}
                    onClick={() => handleDelete(category)}
                  >
                    {busyId === category.id ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    )}
                    Eliminar
                  </Button>
                </div>
              </Card>
            );
          })}

          {anyBlocked && (
            <p className="px-1 text-xs text-muted-foreground">
              Una categoría con productos no se puede eliminar ni cambiar de tipo.
            </p>
          )}
        </div>

        <div ref={formRef} className="scroll-mt-4 lg:sticky lg:top-6">
          <Panel
            title={editing ? "Editar categoría" : "Nueva categoría"}
            subtitle={editing ? editing.name : "Para organizar el catálogo."}
          >
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="gap-1.5">
                      <FormLabel>Nombre</FormLabel>
                      <FormControl>
                        <Input className="h-10 md:h-9" placeholder="Ej. Faldas" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem className="gap-1.5">
                      <FormLabel>Tipo</FormLabel>
                      <div className="flex flex-wrap gap-2">
                        {(Object.keys(TYPE_LABEL) as CategoryType[]).map((type) => (
                          <button
                            key={type}
                            type="button"
                            aria-pressed={field.value === type}
                            disabled={typeLocked}
                            onClick={() => field.onChange(type)}
                            className={cn(
                              "h-9 rounded-full border px-3.5 text-[13px] font-bold transition-colors disabled:opacity-60 md:h-8",
                              field.value === type
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-line bg-card"
                            )}
                          >
                            {TYPE_LABEL[type]}
                          </button>
                        ))}
                      </div>
                      {typeLocked && (
                        <p className="text-xs leading-snug text-muted-foreground">
                          El tipo no se puede cambiar porque la categoría ya tiene productos.
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem className="gap-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <FormLabel>
                          Descripción <span className="font-normal text-muted-foreground">(opcional)</span>
                        </FormLabel>
                        <span
                          className={cn(
                            "text-[11px] tabular-nums",
                            description.length > DESCRIPTION_MAX ? "text-destructive" : "text-muted-foreground"
                          )}
                        >
                          {description.length} de {DESCRIPTION_MAX}
                        </span>
                      </div>
                      <FormControl>
                        <Textarea rows={2} placeholder="Ej. Corset más falda o pantalón a juego" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex justify-end gap-2">
                  {editing && (
                    <Button type="button" variant="outline" className="h-9 md:h-8" onClick={cancelEdit}>
                      Cancelar
                    </Button>
                  )}
                  <Button type="submit" className="h-9 md:h-8" disabled={form.formState.isSubmitting}>
                    {form.formState.isSubmitting ? "Guardando…" : editing ? "Guardar cambios" : "Crear categoría"}
                  </Button>
                </div>
              </form>
            </Form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
