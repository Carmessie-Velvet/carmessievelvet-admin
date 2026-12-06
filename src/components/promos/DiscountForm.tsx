"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ChevronDown, Search, X } from "lucide-react";
import { discountService } from "@/services/discount-service";
import { ApiError } from "@/lib/api-client";
import { formatCurrency } from "@/lib/format-currency";
import { discountLabel, discountName, toDateTimeInput } from "@/lib/promo-view";
import { Panel } from "@/components/today/panels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Pills } from "@/components/promos/Pills";
import { FIELD, Hint, ITEM } from "@/components/promos/form-bits";
import type { ApiProduct } from "@/types/catalog";
import type { ApiProductDiscount } from "@/types/discounts";
import { cn } from "@/lib/utils";

const discountFormSchema = z
  .object({
    name: z.string().max(100, "Máximo 100 caracteres"),
    percentage: z.number().min(0.01, "Debe ser mayor a 0").max(100, "No puede pasar de 100%"),
    // Una sola forma de terminar: nunca fecha y duración a la vez (la API lo rechaza).
    endMode: z.enum(["none", "date", "hours"]),
    endsAt: z.string(),
    durationHours: z.union([z.number().int("Debe ser un número entero").min(1, "Mínimo 1 hora"), z.nan()]),
    productIds: z.array(z.string()).min(1, "Elige al menos un producto"),
  })
  .superRefine((v, ctx) => {
    if (v.endMode === "date" && !v.endsAt) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Elige la fecha y la hora de fin" });
    }
    if (v.endMode === "hours" && Number.isNaN(v.durationHours)) {
      ctx.addIssue({ code: "custom", path: ["durationHours"], message: "Escribe cuántas horas" });
    }
  });

type DiscountFormValues = z.infer<typeof discountFormSchema>;

function initialValues(discount: ApiProductDiscount | null): DiscountFormValues {
  if (!discount) {
    return { name: "", percentage: 10, endMode: "none", endsAt: "", durationHours: NaN, productIds: [] };
  }
  return {
    name: discount.name ?? "",
    percentage: discount.percentage,
    endMode: discount.endsAt ? "date" : "none",
    endsAt: toDateTimeInput(discount.endsAt),
    durationHours: NaN,
    productIds: discount.products.map((p) => p.id),
  };
}

interface PickerItem {
  id: string;
  name: string;
  /** `null` si el producto ya no está en el catálogo activo (se sigue mostrando para poder quitarlo). */
  price: number | null;
}

/**
 * Crear o editar un descuento: el porcentaje que baja el precio de uno o
 * varios productos, sin código. Se termina de una sola forma — sin fecha,
 * en una fecha o después de unas horas — y un producto solo puede tener un
 * descuento activo a la vez (los que ya lo tienen aparecen deshabilitados).
 * Una fecha de fin ya guardada se puede cambiar pero no quitar (la API no
 * tiene forma de borrarla), así que «Sin fecha de fin» no se ofrece ahí.
 *
 * En teléfono la lista de productos se despliega con un botón; en pantalla
 * ancha está siempre a la vista. El padre lo monta con `key`.
 */
export function DiscountForm({
  discount,
  discounts,
  products,
  now,
  onSaved,
  onClose,
}: {
  discount: ApiProductDiscount | null;
  /** Todos los descuentos, para saber qué productos ya tienen uno activo. */
  discounts: ApiProductDiscount[];
  products: ApiProduct[];
  now: Date;
  onSaved: (discount: ApiProductDiscount) => void;
  onClose: () => void;
}) {
  const editing = discount !== null;
  const initial = useMemo(() => initialValues(discount), [discount]);
  const [query, setQuery] = useState("");
  const [pickerOpen, setPickerOpen] = useState(editing);

  const form = useForm<DiscountFormValues>({
    resolver: zodResolver(discountFormSchema),
    defaultValues: initial,
  });
  const percentage = useWatch({ control: form.control, name: "percentage" });
  const endMode = useWatch({ control: form.control, name: "endMode" });
  const productIds = useWatch({ control: form.control, name: "productIds" });

  /** Producto → el descuento que ya lo tiene activo (sin contar el que se está editando). */
  const taken = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of discounts) {
      if (d.id === discount?.id || !d.enabled) continue;
      if (d.endsAt && new Date(d.endsAt) < now) continue;
      for (const p of d.products) map.set(p.id, discountLabel(d));
    }
    return map;
  }, [discounts, discount, now]);

  const items = useMemo<PickerItem[]>(() => {
    const list: PickerItem[] = products.map((p) => ({ id: p.id, name: p.name, price: p.price }));
    for (const p of discount?.products ?? []) {
      if (!list.some((i) => i.id === p.id)) list.push({ id: p.id, name: p.name, price: null });
    }
    return list;
  }, [products, discount]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
  }, [items, query]);

  const pct = Math.min(100, Math.max(0, Number.isFinite(percentage) ? percentage : 0));
  const hadEnd = Boolean(discount?.endsAt);
  const endOptions = [
    ...(hadEnd ? [] : [{ value: "none" as const, label: "Sin fecha de fin" }]),
    { value: "date" as const, label: "En una fecha" },
    { value: "hours" as const, label: "Después de unas horas" },
  ];

  async function onSubmit(values: DiscountFormValues) {
    // Una fecha que no se tocó no se manda: la API la deja como está.
    const endsAt =
      values.endMode === "date" && (!editing || values.endsAt !== initial.endsAt)
        ? new Date(values.endsAt).toISOString()
        : undefined;
    const durationHours = values.endMode === "hours" ? values.durationHours : undefined;
    const name = values.name.trim();

    try {
      const saved = editing
        ? await discountService.updateDiscount(discount.id, {
            name,
            percentage: values.percentage,
            endsAt,
            durationHours,
            productIds: values.productIds,
          })
        : await discountService.createDiscount({
            name: name || undefined,
            percentage: values.percentage,
            endsAt,
            durationHours,
            productIds: values.productIds,
            enabled: true,
          });
      toast.success(editing ? "Descuento actualizado." : "Descuento creado.");
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar el descuento.");
    }
  }

  return (
    <Panel
      title={editing ? `Editar ${discountName(discount)}` : "Nuevo descuento"}
      subtitle="El precio baja solo, sin código."
      action={
        <Button type="button" variant="ghost" className="h-8 gap-1 px-2 text-[13px]" onClick={onClose}>
          <X className="size-3.5" aria-hidden="true" />
          Cerrar
        </Button>
      }
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
          <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>
                    Nombre <Hint>(opcional)</Hint>
                  </FormLabel>
                  <FormControl>
                    <Input className={FIELD} placeholder="Ej. Venta de verano" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="percentage"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>Porcentaje</FormLabel>
                  <FormControl>
                    <Input
                      className={FIELD}
                      type="number"
                      min={0.01}
                      max={100}
                      step="0.01"
                      inputMode="decimal"
                      placeholder="15"
                      value={field.value || ""}
                      onChange={(e) => field.onChange(Number.isNaN(e.target.valueAsNumber) ? 0 : e.target.valueAsNumber)}
                      onBlur={field.onBlur}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="endMode"
            render={({ field }) => (
              <FormItem className={ITEM}>
                <FormLabel>Cuándo termina</FormLabel>
                <Pills label="Cuándo termina" value={field.value} onChange={field.onChange} options={endOptions} />
                {hadEnd && <p className="text-xs text-muted-foreground">La fecha de fin se puede cambiar, no quitar.</p>}
              </FormItem>
            )}
          />

          {endMode === "date" && (
            <FormField
              control={form.control}
              name="endsAt"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>Fecha y hora de fin</FormLabel>
                  <FormControl>
                    <Input className={FIELD} type="datetime-local" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          {endMode === "hours" && (
            <FormField
              control={form.control}
              name="durationHours"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>
                    Duración en horas <Hint>(desde que lo guardas)</Hint>
                  </FormLabel>
                  <FormControl>
                    <Input
                      className={cn(FIELD, "sm:w-40")}
                      type="number"
                      min={1}
                      step="1"
                      inputMode="numeric"
                      placeholder="Ej. 6"
                      value={Number.isNaN(field.value) ? "" : field.value}
                      onChange={(e) => field.onChange(e.target.value === "" ? NaN : e.target.valueAsNumber)}
                      onBlur={field.onBlur}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          <FormField
            control={form.control}
            name="productIds"
            render={({ field }) => (
              <FormItem className={ITEM}>
                <FormLabel>
                  Productos <Hint>(al menos 1{productIds.length > 0 ? ` · ${productIds.length} ${productIds.length === 1 ? "elegido" : "elegidos"}` : ""})</Hint>
                </FormLabel>

                <Button
                  type="button"
                  variant="outline"
                  aria-expanded={pickerOpen}
                  className="h-10 justify-between gap-2 px-3 text-[13px] md:hidden"
                  onClick={() => setPickerOpen((open) => !open)}
                >
                  {productIds.length > 0
                    ? `${productIds.length} ${productIds.length === 1 ? "producto elegido" : "productos elegidos"}`
                    : "Elegir productos"}
                  <ChevronDown className={cn("size-4 transition-transform", pickerOpen && "rotate-180")} aria-hidden="true" />
                </Button>

                <div className={cn("flex-col gap-2", pickerOpen ? "flex" : "hidden", "md:flex")}>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar producto…"
                      aria-label="Buscar producto"
                      className="h-9 pl-8 md:h-8"
                    />
                  </div>
                  <ul className="max-h-60 divide-y divide-border overflow-y-auto rounded-xl border border-border">
                    {visible.length === 0 && (
                      <li className="px-3 py-3 text-[13px] text-muted-foreground">Ningún producto coincide.</li>
                    )}
                    {visible.map((item) => {
                      const checked = field.value.includes(item.id);
                      const takenBy = taken.get(item.id);
                      const disabled = Boolean(takenBy) && !checked;
                      const note = disabled
                        ? "Ya tiene un descuento activo"
                        : checked && item.price !== null
                          ? `Quedaría en ${formatCurrency(item.price * (1 - pct / 100))}`
                          : item.price === null
                            ? "Ya no está en el catálogo activo"
                            : null;
                      return (
                        <li key={item.id}>
                          <label
                            title={disabled ? `Lo tiene «${takenBy}»` : undefined}
                            className={cn(
                              "grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 px-3 py-1.5",
                              disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted/60"
                            )}
                          >
                            <input
                              type="checkbox"
                              className="size-4 accent-primary"
                              checked={checked}
                              disabled={disabled}
                              onChange={() =>
                                field.onChange(
                                  checked ? field.value.filter((id) => id !== item.id) : [...field.value, item.id]
                                )
                              }
                            />
                            <span className="min-w-0">
                              <span className="block truncate text-[13px] font-bold">{item.name}</span>
                              {note && (
                                <span
                                  className={cn(
                                    "block truncate text-xs",
                                    disabled ? "text-chip-amber-fg" : "text-muted-foreground"
                                  )}
                                >
                                  {note}
                                </span>
                              )}
                            </span>
                            {item.price !== null && (
                              <span className="text-[13px] text-muted-foreground tabular-nums">{formatCurrency(item.price)}</span>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <FormMessage />
                <p className="text-xs text-muted-foreground">Un producto solo puede tener un descuento activo a la vez.</p>
              </FormItem>
            )}
          />

          <div className="flex justify-end gap-2 pt-0.5">
            <Button type="button" variant="outline" className="h-9 md:h-8" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" className="h-9 md:h-8" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Guardando…" : editing ? "Guardar cambios" : "Crear descuento"}
            </Button>
          </div>
        </form>
      </Form>
    </Panel>
  );
}
