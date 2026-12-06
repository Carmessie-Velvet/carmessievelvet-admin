"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { enviatodoService } from "@/services/enviatodo-service";
import { ApiError } from "@/lib/api-client";
import { Panel } from "@/components/today/panels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FIELD, FIELD_SELECT, Hint, ITEM } from "@/components/promos/form-bits";
import type { ApiShippingOrigin, MxState } from "@/types/shipping";

const originSchema = z.object({
  name: z.string().min(1, "Requerido"),
  company: z.string(),
  phone: z.string().min(1, "Requerido"),
  email: z.string().email("Correo inválido"),
  street: z.string().min(1, "Requerido"),
  extNumber: z.string().min(1, "Requerido"),
  intNumber: z.string(),
  suburb: z.string().min(1, "Requerido"),
  municipality: z.string().min(1, "Requerido"),
  town: z.string().min(1, "Requerido"),
  stateCode: z.string().min(1, "Elige un estado"),
  postalCode: z.string().min(1, "Requerido"),
  reference: z.string(),
});

type OriginFormValues = z.infer<typeof originSchema>;

const emptyValues: OriginFormValues = {
  name: "",
  company: "",
  phone: "",
  email: "",
  street: "",
  extNumber: "",
  intNumber: "",
  suburb: "",
  municipality: "",
  town: "",
  stateCode: "",
  postalCode: "",
  reference: "",
};

function toFormValues(origin: ApiShippingOrigin): OriginFormValues {
  return {
    name: origin.name,
    company: origin.company ?? "",
    phone: origin.phone,
    email: origin.email,
    street: origin.street,
    extNumber: origin.extNumber,
    intNumber: origin.intNumber ?? "",
    suburb: origin.suburb,
    municipality: origin.municipality,
    town: origin.town,
    stateCode: origin.stateCode,
    postalCode: origin.postalCode,
    reference: origin.reference ?? "",
  };
}

function toPayload(values: OriginFormValues): ApiShippingOrigin {
  return {
    name: values.name,
    company: values.company || undefined,
    phone: values.phone,
    email: values.email,
    street: values.street,
    extNumber: values.extNumber,
    intNumber: values.intNumber || undefined,
    suburb: values.suburb,
    municipality: values.municipality,
    town: values.town,
    stateCode: values.stateCode,
    postalCode: values.postalCode,
    reference: values.reference || undefined,
  };
}

/** Una celda del formulario: etiqueta, campo y mensaje de error, sobre la rejilla de 12 columnas. */
function Cell({
  form,
  name,
  label,
  hint,
  span,
  placeholder,
  type,
}: {
  form: ReturnType<typeof useForm<OriginFormValues>>;
  name: keyof OriginFormValues;
  label: string;
  hint?: string;
  span: string;
  placeholder?: string;
  type?: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className={`${ITEM} ${span}`}>
          <FormLabel>
            {label} {hint && <Hint>{hint}</Hint>}
          </FormLabel>
          <FormControl>
            <Input className={FIELD} type={type} placeholder={placeholder} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * La dirección desde la que salen los paquetes: Enviatodo la necesita para
 * cotizar y generar cada guía. Si ya hay una guardada se muestra como un resumen
 * con «Editar»; si no, directo el formulario con un aviso de que falta.
 */
export function ShippingOriginPanel({
  origin,
  states,
  onSaved,
}: {
  origin: ApiShippingOrigin | null;
  states: MxState[];
  onSaved: (origin: ApiShippingOrigin) => void;
}) {
  const [editing, setEditing] = useState(origin === null);
  const form = useForm<OriginFormValues>({
    resolver: zodResolver(originSchema),
    defaultValues: origin ? toFormValues(origin) : emptyValues,
    mode: "onBlur",
  });

  async function onSubmit(values: OriginFormValues) {
    try {
      const updated = await enviatodoService.updateShippingOrigin(toPayload(values));
      form.reset(toFormValues(updated));
      onSaved(updated);
      setEditing(false);
      toast.success("Dirección de origen guardada.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar la dirección de origen.");
    }
  }

  function cancelEdit() {
    if (origin) form.reset(toFormValues(origin));
    setEditing(false);
  }

  const stateName = (code: string) => states.find((s) => s.code === code)?.name ?? code;

  return (
    <Panel
      title="Dirección de origen"
      subtitle="De dónde salen los paquetes. Sin ella no se pueden generar guías."
      action={
        !editing && origin ? (
          <Button type="button" variant="outline" className="h-9 gap-1.5 px-3 text-[13px] md:h-8" onClick={() => setEditing(true)}>
            <Pencil className="size-3.5" aria-hidden="true" />
            Editar
          </Button>
        ) : null
      }
    >
      {!editing && origin && (
        <div className="flex flex-col gap-0.5 text-[13px] leading-snug">
          <p className="font-black">
            {origin.name}
            {origin.company && <span className="font-normal text-muted-foreground"> · {origin.company}</span>}
          </p>
          <p>
            {origin.street} {origin.extNumber}
            {origin.intNumber ? `, int. ${origin.intNumber}` : ""}
          </p>
          <p>
            {origin.suburb}, {origin.municipality}, {origin.town}, {stateName(origin.stateCode)} {origin.postalCode}
          </p>
          <p className="text-muted-foreground">
            {origin.phone} · {origin.email}
          </p>
          {origin.reference && <p className="text-muted-foreground">Referencia: {origin.reference}</p>}
        </div>
      )}

      {editing && (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
            {!origin && (
              <p className="rounded-lg bg-chip-amber px-3 py-2 text-[13px] font-bold text-chip-amber-fg">Falta la dirección de origen. Llénala para poder generar guías.</p>
            )}
            <div className="grid grid-cols-12 gap-x-3 gap-y-2.5">
              <Cell form={form} name="name" label="Nombre o razón social" span="col-span-12 sm:col-span-6" placeholder="Taller Carmessie" />
              <Cell form={form} name="company" label="Empresa" hint="(opcional)" span="col-span-12 sm:col-span-6" />
              <Cell form={form} name="phone" label="Teléfono" span="col-span-12 sm:col-span-6" placeholder="55 1234 5678" />
              <Cell form={form} name="email" label="Correo" type="email" span="col-span-12 sm:col-span-6" placeholder="envios@tienda.com" />
              <Cell form={form} name="street" label="Calle" span="col-span-12 sm:col-span-6" />
              <Cell form={form} name="extNumber" label="Núm. ext." span="col-span-6 sm:col-span-3" />
              <Cell form={form} name="intNumber" label="Int." hint="(opcional)" span="col-span-6 sm:col-span-3" />
              <Cell form={form} name="suburb" label="Colonia" span="col-span-12 sm:col-span-6" />
              <Cell form={form} name="municipality" label="Municipio o alcaldía" span="col-span-12 sm:col-span-6" />
              <Cell form={form} name="town" label="Ciudad" span="col-span-12 sm:col-span-4" />
              <FormField
                control={form.control}
                name="stateCode"
                render={({ field }) => (
                  <FormItem className={`${ITEM} col-span-8 sm:col-span-5`}>
                    <FormLabel>Estado</FormLabel>
                    <Select value={field.value || null} onValueChange={(v) => field.onChange(v ?? "")}>
                      <FormControl>
                        <SelectTrigger className={`${FIELD_SELECT} w-full`}>
                          <SelectValue placeholder="Elige">{(code: string) => (code ? stateName(code) : "Elige")}</SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {states.map((state) => (
                          <SelectItem key={state.code} value={state.code}>
                            {state.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Cell form={form} name="postalCode" label="Código postal" span="col-span-4 sm:col-span-3" />
              <Cell form={form} name="reference" label="Referencia" hint="(opcional)" span="col-span-12" placeholder="Portón negro, junto a la farmacia" />
            </div>

            <div className="flex justify-end gap-2">
              {origin && (
                <Button type="button" variant="outline" className="h-9 md:h-8" onClick={cancelEdit}>
                  Cancelar
                </Button>
              )}
              <Button type="submit" className="h-9 md:h-8" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Guardando…" : "Guardar dirección"}
              </Button>
            </div>
          </form>
        </Form>
      )}
    </Panel>
  );
}
