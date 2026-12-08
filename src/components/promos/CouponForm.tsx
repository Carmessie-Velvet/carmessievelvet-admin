"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { X } from "lucide-react";
import { couponService } from "@/services/coupon-service";
import { ApiError } from "@/lib/api-client";
import { dayToIso, toDateInput } from "@/lib/promo-view";
import { Panel } from "@/components/today/panels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Pills } from "@/components/promos/Pills";
import { FIELD, Hint, ITEM } from "@/components/promos/form-bits";
import type { ApiCoupon } from "@/types/coupons";

const couponFormSchema = z
  .object({
    code: z.string().refine((v) => v === "" || /^[A-Z0-9]{8}$/.test(v), "Son 8 letras o números (o déjalo vacío)"),
    description: z.string().max(200, "Máximo 200 caracteres"),
    discountType: z.enum(["PERCENTAGE", "FIXED_AMOUNT"]),
    discountValue: z.number().positive("Debe ser mayor a 0"),
    maxUses: z.union([z.number().int("Debe ser un número entero").min(1, "Mínimo 1"), z.nan()]),
    startsAt: z.string(),
    endsAt: z.string(),
  })
  .refine((v) => v.discountType !== "PERCENTAGE" || v.discountValue <= 100, {
    message: "No puede pasar de 100%",
    path: ["discountValue"],
  })
  .refine((v) => !v.startsAt || !v.endsAt || v.endsAt >= v.startsAt, {
    message: "No puede ser antes de «Desde»",
    path: ["endsAt"],
  });

type CouponFormValues = z.infer<typeof couponFormSchema>;

function initialValues(coupon: ApiCoupon | null): CouponFormValues {
  if (!coupon) {
    return {
      code: "",
      description: "",
      discountType: "PERCENTAGE",
      discountValue: 10,
      maxUses: NaN,
      startsAt: "",
      endsAt: "",
    };
  }
  return {
    code: coupon.code,
    description: coupon.description ?? "",
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    maxUses: coupon.maxUses ?? NaN,
    startsAt: toDateInput(coupon.startsAt),
    endsAt: toDateInput(coupon.endsAt),
  };
}

/**
 * Crear o editar un cupón. El código son 8 letras o números en mayúsculas y
 * no se puede cambiar después (si se deja vacío, la API genera uno). Las
 * fechas «Desde» y «Hasta» son por día: el cupón vale desde el principio del
 * primero hasta el final del último. Una fecha o un límite ya guardados se
 * pueden cambiar pero no quitar — la API no tiene forma de borrarlos —, y el
 * formulario lo dice en vez de fingir que los quitó.
 *
 * El padre lo monta con `key` para que cada cupón (o «nuevo») arranque limpio.
 */
export function CouponForm({
  coupon,
  onSaved,
  onClose,
}: {
  coupon: ApiCoupon | null;
  onSaved: (coupon: ApiCoupon) => void;
  onClose: () => void;
}) {
  const editing = coupon !== null;
  const initial = initialValues(coupon);
  const form = useForm<CouponFormValues>({
    resolver: zodResolver(couponFormSchema),
    defaultValues: initial,
  });
  const discountType = useWatch({ control: form.control, name: "discountType" });
  const startsAtValue = useWatch({ control: form.control, name: "startsAt" });

  async function onSubmit(values: CouponFormValues) {
    const hasMaxUses = !Number.isNaN(values.maxUses);

    if (editing) {
      let blocked = false;
      if (initial.startsAt && !values.startsAt) {
        form.setError("startsAt", { message: "Se puede cambiar, pero no quitar" });
        blocked = true;
      }
      if (initial.endsAt && !values.endsAt) {
        form.setError("endsAt", { message: "Se puede cambiar, pero no quitar" });
        blocked = true;
      }
      if (!Number.isNaN(initial.maxUses) && !hasMaxUses) {
        form.setError("maxUses", { message: "Se puede cambiar, pero no quitar" });
        blocked = true;
      }
      if (blocked) return;
    }

    // Una fecha que no se tocó se manda tal cual la guardó la API (no se redondea al día).
    const startsAt =
      values.startsAt && (!editing || values.startsAt !== initial.startsAt) ? dayToIso(values.startsAt, "start") : undefined;
    const endsAt =
      values.endsAt && (!editing || values.endsAt !== initial.endsAt) ? dayToIso(values.endsAt, "end") : undefined;

    try {
      const saved = editing
        ? await couponService.updateCoupon(coupon.id, {
            description: values.description.trim(),
            discountType: values.discountType,
            discountValue: values.discountValue,
            maxUses: hasMaxUses ? values.maxUses : undefined,
            startsAt,
            endsAt,
          })
        : await couponService.createCoupon({
            code: values.code || undefined,
            description: values.description.trim() || undefined,
            discountType: values.discountType,
            discountValue: values.discountValue,
            maxUses: hasMaxUses ? values.maxUses : undefined,
            startsAt,
            endsAt,
            enabled: true,
          });
      toast.success(editing ? "Cupón actualizado." : `Cupón ${saved.code} creado.`);
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar el cupón.");
    }
  }

  return (
    <Panel
      title={editing ? `Editar ${coupon.code}` : "Nuevo cupón"}
      subtitle="La compradora escribe el código al pagar."
      action={
        <Button type="button" variant="ghost" className="h-8 gap-1 px-2 text-[13px]" onClick={onClose}>
          <X className="size-3.5" aria-hidden="true" />
          Cerrar
        </Button>
      }
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
          <FormField
            control={form.control}
            name="code"
            render={({ field }) => (
              <FormItem className={ITEM}>
                <FormLabel>
                  Código <Hint>{editing ? "(no se puede cambiar)" : "(8 letras o números)"}</Hint>
                </FormLabel>
                <FormControl>
                  <Input
                    className={`${FIELD} font-bold tracking-wider placeholder:font-normal placeholder:tracking-normal`}
                    placeholder={editing ? undefined : "Vacío = se genera solo"}
                    autoCapitalize="characters"
                    autoComplete="off"
                    disabled={editing}
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
                    onBlur={field.onBlur}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem className={ITEM}>
                <FormLabel>
                  Nota para tu equipo <Hint>(opcional)</Hint>
                </FormLabel>
                <FormControl>
                  <Input className={FIELD} placeholder="Ej. Campaña de temporada" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="discountType"
            render={({ field }) => (
              <FormItem className={ITEM}>
                <FormLabel>Tipo de descuento</FormLabel>
                <Pills
                  label="Tipo de descuento"
                  value={field.value}
                  onChange={(v) => {
                    field.onChange(v);
                    void form.trigger("discountValue");
                  }}
                  options={[
                    { value: "PERCENTAGE", label: "Porcentaje" },
                    { value: "FIXED_AMOUNT", label: "Monto fijo" },
                  ]}
                />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="discountValue"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>{discountType === "PERCENTAGE" ? "Porcentaje" : "Monto en pesos"}</FormLabel>
                  <FormControl>
                    <Input
                      className={FIELD}
                      type="number"
                      min={0.01}
                      max={discountType === "PERCENTAGE" ? 100 : undefined}
                      step="0.01"
                      inputMode="decimal"
                      placeholder={discountType === "PERCENTAGE" ? "15" : "200"}
                      value={field.value || ""}
                      onChange={(e) => field.onChange(Number.isNaN(e.target.valueAsNumber) ? 0 : e.target.valueAsNumber)}
                      onBlur={field.onBlur}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="maxUses"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>
                    Usos máximos <Hint className="hidden sm:inline">(opcional)</Hint>
                  </FormLabel>
                  <FormControl>
                    <Input
                      className={FIELD}
                      type="number"
                      min={1}
                      step="1"
                      inputMode="numeric"
                      placeholder="Sin límite"
                      value={Number.isNaN(field.value) ? "" : field.value}
                      onChange={(e) => field.onChange(e.target.value === "" ? NaN : e.target.valueAsNumber)}
                      onBlur={field.onBlur}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField
              control={form.control}
              name="startsAt"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>
                    Desde <Hint>(opcional)</Hint>
                  </FormLabel>
                  <FormControl>
                    <Input className={FIELD} type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="endsAt"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>
                    Hasta <Hint>(opcional)</Hint>
                  </FormLabel>
                  <FormControl>
                    <Input className={FIELD} type="date" min={startsAtValue || undefined} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="flex justify-end gap-2 pt-0.5">
            <Button type="button" variant="outline" className="h-9 md:h-8" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" className="h-9 md:h-8" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Guardando…" : editing ? "Guardar cambios" : "Crear cupón"}
            </Button>
          </div>
        </form>
      </Form>
    </Panel>
  );
}
