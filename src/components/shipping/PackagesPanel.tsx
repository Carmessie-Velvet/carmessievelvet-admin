"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, PackageSearch, Pencil, Plus, Trash2 } from "lucide-react";
import { enviatodoService } from "@/services/enviatodo-service";
import { ApiError } from "@/lib/api-client";
import { Panel } from "@/components/today/panels";
import { StatusChip } from "@/components/ui/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { FIELD, Hint, ITEM } from "@/components/promos/form-bits";
import type { ApiEnviatodoPackage, CreateApiEnviatodoPackagePayload } from "@/types/shipping";

/**
 * `POST /shipping/packages` no tiene un `PATCH` equivalente (Enviatodo no lo
 * expone de forma confiable) — «editar» un paquete crea uno nuevo con estos
 * valores y borra el anterior, ver `onSubmit`.
 */
const packageFormSchema = z.object({
  name: z.string().min(1, "Requerido").max(100, "Máximo 100 caracteres"),
  packageContent: z.string().min(1, "Requerido").max(200, "Máximo 200 caracteres"),
  height: z.number().positive("Mayor a 0"),
  width: z.number().positive("Mayor a 0"),
  length: z.number().positive("Mayor a 0"),
  weight: z.number().positive("Mayor a 0"),
  amountPkg: z.number().min(0).optional(),
});

type PackageFormValues = z.infer<typeof packageFormSchema>;

const emptyValues: PackageFormValues = { name: "", packageContent: "", height: 0, width: 0, length: 0, weight: 0, amountPkg: undefined };

/** Los campos numéricos del paquete llegan como string del backend (passthrough de Enviatodo). */
function toFormValues(pkg: ApiEnviatodoPackage): PackageFormValues {
  return {
    name: pkg.name ?? "",
    packageContent: pkg.package_content ?? "",
    height: Number(pkg.height ?? 0),
    width: Number(pkg.width ?? 0),
    length: Number(pkg.length ?? 0),
    weight: Number(pkg.weight ?? 0),
    amountPkg: pkg.amount_pkg ? Number(pkg.amount_pkg) : undefined,
  };
}

function numberFieldProps(value: number, onChange: (n: number) => void) {
  return {
    type: "number" as const,
    min: 0,
    step: "0.01",
    inputMode: "decimal" as const,
    value: value || "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(Number.isNaN(e.target.valueAsNumber) ? 0 : e.target.valueAsNumber),
  };
}

/** «Ropa · 30 × 25 × 10 cm · 1 kg» */
function packageInfo(pkg: ApiEnviatodoPackage): string {
  const parts: string[] = [];
  if (pkg.package_content) parts.push(pkg.package_content);
  if (pkg.length && pkg.width && pkg.height) parts.push(`${pkg.length} × ${pkg.width} × ${pkg.height} cm`);
  if (pkg.weight) parts.push(`${pkg.weight} kg`);
  return parts.join(" · ");
}

/**
 * Las cajas guardadas en Enviatodo: al generar cada guía se elige una desde el
 * detalle de la orden, y sus medidas cambian el precio de la cotización. El
 * paquete predeterminado no se puede eliminar (lo fija la configuración del
 * servidor, no este formulario).
 */
export function PackagesPanel({
  packages,
  error,
  onChange,
}: {
  packages: ApiEnviatodoPackage[] | null;
  error: string | null;
  onChange: (packages: ApiEnviatodoPackage[]) => void;
}) {
  const { confirm } = useConfirmDialog();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ApiEnviatodoPackage | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const form = useForm<PackageFormValues>({
    resolver: zodResolver(packageFormSchema),
    defaultValues: emptyValues,
  });

  function openCreate() {
    setEditing(null);
    form.reset(emptyValues);
    setDialogOpen(true);
  }

  function openEdit(pkg: ApiEnviatodoPackage) {
    setEditing(pkg);
    form.reset(toFormValues(pkg));
    setDialogOpen(true);
  }

  async function onSubmit(values: PackageFormValues) {
    const payload: CreateApiEnviatodoPackagePayload = {
      name: values.name,
      packageContent: values.packageContent,
      height: values.height,
      width: values.width,
      length: values.length,
      weight: values.weight,
      amountPkg: values.amountPkg,
    };
    const current = packages ?? [];

    try {
      // La respuesta del propio POST es el registro completo y confiable — a
      // diferencia de GET /shipping/packages, que puede tardar en reflejar un
      // paquete recién creado (quirk del sandbox de Enviatodo). Por eso el estado
      // se actualiza con esta respuesta, nunca recargando la lista después.
      const created = await enviatodoService.createPackage(payload);
      const previousId = editing?.id;

      if (previousId) {
        try {
          await enviatodoService.deletePackage(previousId);
        } catch {
          // «Editar» es crear + borrar (Enviatodo no tiene PATCH). Si el borrado
          // falla (por ejemplo, era el predeterminado), el nuevo ya quedó
          // guardado: se avisa en vez de fingir que todo salió perfecto.
          toast.error("Se creó el paquete nuevo, pero no se pudo borrar el anterior (puede ser el predeterminado). Bórralo a mano si ya no lo necesitas.");
          onChange([...current, created]);
          setDialogOpen(false);
          return;
        }
      }

      onChange([...(previousId ? current.filter((p) => p.id !== previousId) : current), created]);
      setDialogOpen(false);
      toast.success(editing ? "Paquete actualizado." : "Paquete creado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar el paquete.");
    }
  }

  async function handleDelete(pkg: ApiEnviatodoPackage) {
    if (!pkg.id) return;
    const ok = await confirm({
      title: `¿Eliminar el paquete «${pkg.name ?? pkg.id}»?`,
      description: "Deja de aparecer al generar guías.",
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;

    setBusyId(pkg.id);
    try {
      await enviatodoService.deletePackage(pkg.id);
      onChange((packages ?? []).filter((p) => p.id !== pkg.id));
      toast.success("Paquete eliminado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo eliminar el paquete.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Panel
      title="Paquetes"
      subtitle="Cambian el precio de la cotización."
      action={
        <Button type="button" variant="outline" className="h-9 gap-1.5 px-3 text-[13px] md:h-8" onClick={openCreate}>
          <Plus className="size-4" aria-hidden="true" />
          Agregar paquete
        </Button>
      }
    >
      {error && <p className="rounded-lg bg-chip-red px-3 py-2 text-[13px] font-bold text-chip-red-fg">{error}</p>}

      {!packages && !error && (
        <div className="flex items-center justify-center py-6 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {packages && packages.length === 0 && (
        <p className="flex items-center gap-2 py-1 text-[13px] text-muted-foreground">
          <PackageSearch className="size-4 shrink-0" aria-hidden="true" />
          Todavía no hay paquetes. Agrega uno para poder cotizar y generar guías.
        </p>
      )}

      {packages && packages.length > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {packages.map((pkg) => (
            <li key={pkg.id ?? pkg.name} className="flex items-center gap-2 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-black">
                  {pkg.name ?? pkg.id}
                  {pkg.isDefault && (
                    <StatusChip tone="plum" className="px-2 py-0.5 text-[11px]">
                      Predeterminado
                    </StatusChip>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">{packageInfo(pkg)}</p>
              </div>
              <Button type="button" variant="ghost" className="size-9 shrink-0 px-0 md:size-8" onClick={() => openEdit(pkg)} aria-label={`Editar ${pkg.name ?? pkg.id}`} title="Editar">
                <Pencil className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="size-9 shrink-0 px-0 md:size-8"
                disabled={pkg.isDefault || busyId === pkg.id}
                onClick={() => void handleDelete(pkg)}
                aria-label={`Eliminar ${pkg.name ?? pkg.id}`}
                title={pkg.isDefault ? "No se elimina: es el predeterminado" : "Eliminar"}
              >
                {busyId === pkg.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="size-3.5 text-muted-foreground" aria-hidden="true" />}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Editar ${editing.name ?? "paquete"}` : "Paquete nuevo"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Enviatodo no deja modificar un paquete: se crea uno nuevo con estos datos y se borra el anterior."
                : "Las medidas de la caja. Enviatodo calcula el peso que cobra."}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className={ITEM}>
                      <FormLabel>Nombre</FormLabel>
                      <FormControl>
                        <Input className={FIELD} placeholder="Caja chica" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="packageContent"
                  render={({ field }) => (
                    <FormItem className={ITEM}>
                      <FormLabel>Contenido</FormLabel>
                      <FormControl>
                        <Input className={FIELD} placeholder="Ropa" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    ["length", "Largo (cm)"],
                    ["width", "Ancho (cm)"],
                    ["height", "Alto (cm)"],
                    ["weight", "Peso (kg)"],
                  ] as const
                ).map(([name, label]) => (
                  <FormField
                    key={name}
                    control={form.control}
                    name={name}
                    render={({ field }) => (
                      <FormItem className={ITEM}>
                        <FormLabel>{label}</FormLabel>
                        <FormControl>
                          <Input className={FIELD} {...numberFieldProps(field.value, field.onChange)} onBlur={field.onBlur} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>
              <FormField
                control={form.control}
                name="amountPkg"
                render={({ field }) => (
                  <FormItem className={ITEM}>
                    <FormLabel>
                      Cantidad declarada <Hint>(opcional)</Hint>
                    </FormLabel>
                    <FormControl>
                      <Input className={`${FIELD} sm:w-40`} {...numberFieldProps(field.value ?? 0, field.onChange)} onBlur={field.onBlur} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" className="h-9 md:h-8" onClick={() => setDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" className="h-9 md:h-8" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? "Guardando…" : "Guardar paquete"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
