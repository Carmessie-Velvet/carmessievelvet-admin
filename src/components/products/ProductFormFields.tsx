"use client";

import { useFormContext, useWatch } from "react-hook-form";
import type { ApiCategory } from "@/types/catalog";
import { commonSizes } from "@/mocks/sizes";
import {
  defaultSetComponents,
  type ProductBaseValues,
  type ProductEditFormValues,
} from "@/lib/product-schema";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/today/panels";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { VariantManager } from "@/components/products/VariantManager";
import { ComponentManager } from "@/components/products/ComponentManager";

/**
 * Las secciones «Lo básico» y «Tallas y colores» del formulario de producto,
 * iguales en «Nuevo» y «Editar». Leen el formulario del contexto
 * (`<Form {...form}>`), así que sirven para cualquiera de los dos.
 *
 * En «Nuevo» y en teléfono el formulario se simplifica (como en el diseño
 * del teléfono): sin color ni SKU, «¿Qué es?» en lugar de la categoría y las
 * tallas como botones. Lo demás — color por talla, stock — se hace desde la
 * computadora o al editar. Es la misma información del mismo formulario,
 * solo que presentada más corta.
 */

const FIELD = "h-10 md:h-9";
const FIELD_SELECT = "data-[size=default]:h-10 md:data-[size=default]:h-9";
const ITEM = "gap-1.5";

const KIND_LABEL = { SIMPLE: "Prenda suelta", SET: "Set" } as const;

/** «Corsets · prenda suelta» — el tipo de la categoría decide si el producto lleva tallas o prendas. */
function categoryLabel(category: ApiCategory): string {
  return `${category.name} · ${category.type === "SET" ? "varias prendas" : "prenda suelta"}`;
}

/** Cambia de categoría; si pasa a un set y aún no tiene prendas, arranca con las dos de siempre. */
function useCategoryChange(): (categoryId: string, categories: ApiCategory[]) => void {
  const { getValues, setValue } = useFormContext<ProductBaseValues>();
  return (categoryId, categories) => {
    setValue("categoryId", categoryId, { shouldDirty: true, shouldValidate: true });
    const next = categories.find((c) => c.id === categoryId);
    if (next?.type === "SET" && getValues("components").length === 0) {
      setValue("components", defaultSetComponents(), { shouldDirty: true });
    }
  };
}

export function BasicsSection({
  mode,
  categories,
  isSet,
}: {
  mode: "new" | "edit";
  categories: ApiCategory[];
  isSet: boolean;
}) {
  const { control } = useFormContext<ProductBaseValues>();
  const changeCategory = useCategoryChange();
  const quickOnPhone = mode === "new";
  /** Lo que en teléfono se quita al crear. */
  const desktopOnly = quickOnPhone ? "hidden md:grid" : "";

  return (
    <Panel title="1 · Lo básico">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField
          control={control}
          name="name"
          render={({ field }) => (
            <FormItem className={cn(ITEM, "sm:col-span-2")}>
              <FormLabel>
                Nombre <Hint>(mínimo 3 letras)</Hint>
              </FormLabel>
              <FormControl>
                <Input className={FIELD} placeholder="Ej. Corset Vino Satinado" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="price"
          render={({ field }) => (
            <FormItem className={ITEM}>
              <FormLabel>Precio (MXN)</FormLabel>
              <FormControl>
                <Input
                  className={FIELD}
                  type="number"
                  min={0}
                  step="1"
                  inputMode="numeric"
                  value={field.value || ""}
                  onChange={(e) =>
                    field.onChange(Number.isNaN(e.target.valueAsNumber) ? 0 : e.target.valueAsNumber)
                  }
                  onBlur={field.onBlur}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="categoryId"
          render={({ field }) => (
            <FormItem className={cn(ITEM, desktopOnly)}>
              <FormLabel>Categoría</FormLabel>
              <Select
                value={field.value || null}
                onValueChange={(value) => changeCategory(value ?? "", categories)}
              >
                <FormControl>
                  <SelectTrigger className={cn(FIELD_SELECT, "w-full")}>
                    <SelectValue placeholder="Elige una categoría">
                      {(id: string) => {
                        const found = categories.find((c) => c.id === id);
                        return found ? categoryLabel(found) : "Elige una categoría";
                      }}
                    </SelectValue>
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {categoryLabel(category)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        {!isSet && (
          <FormField
            control={control}
            name="color"
            render={({ field }) => (
              <FormItem className={cn(ITEM, desktopOnly)}>
                <FormLabel>
                  Color principal <Hint>(opcional)</Hint>
                </FormLabel>
                <FormControl>
                  <Input className={FIELD} placeholder="Ej. Vino" {...field} />
                </FormControl>
                <p className="text-[11px] leading-snug text-muted-foreground">
                  Se usa en las tallas que no traen su propio color.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={control}
          name="sku"
          render={({ field }) => (
            <FormItem className={cn(ITEM, desktopOnly, isSet && mode === "new" && "sm:col-span-2")}>
              <FormLabel>
                SKU <Hint>{mode === "new" ? "(opcional)" : ""}</Hint>
              </FormLabel>
              <FormControl>
                <Input
                  className={FIELD}
                  placeholder={mode === "new" ? "Se genera solo si lo dejas vacío" : undefined}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={control}
          name="description"
          render={({ field }) => (
            <FormItem className={cn(ITEM, "sm:col-span-2")}>
              <FormLabel>
                Descripción <Hint>(mínimo 10 letras)</Hint>
              </FormLabel>
              <FormControl>
                <Textarea rows={3} placeholder="Tela, corte, caída, detalles de confección…" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {quickOnPhone && <KindPicker categories={categories} />}
        {mode === "edit" && <StatusField wide={!isSet} />}
      </div>
    </Panel>
  );
}

/** Un texto de ayuda chiquito dentro de una etiqueta. */
function Hint({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <span className="font-normal text-muted-foreground">{children}</span>;
}

/** «¿Qué es?» — solo en teléfono: elige la primera categoría de ese tipo. */
function KindPicker({ categories }: { categories: ApiCategory[] }) {
  const { control } = useFormContext<ProductBaseValues>();
  const changeCategory = useCategoryChange();
  const categoryId = useWatch({ control, name: "categoryId" });
  const current = categories.find((c) => c.id === categoryId);

  return (
    <div className="flex flex-col gap-1.5 md:hidden">
      <span className="text-sm leading-none font-medium">¿Qué es?</span>
      <div className="grid grid-cols-2 gap-2">
        {(["SIMPLE", "SET"] as const).map((type) => {
          const target = categories.find((c) => c.type === type);
          const on = current?.type === type;
          return (
            <button
              key={type}
              type="button"
              aria-pressed={on}
              disabled={!target}
              onClick={() => target && changeCategory(target.id, categories)}
              className={cn(
                "h-10 rounded-xl border text-sm font-extrabold transition-colors disabled:opacity-50",
                on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card"
              )}
            >
              {KIND_LABEL[type]}
            </button>
          );
        })}
      </div>
      {current && <p className="text-[11px] text-muted-foreground">Categoría: {current.name}</p>}
    </div>
  );
}

/** Activo o inactivo, con lo que significa para quien compra. Solo al editar. */
function StatusField({ wide }: { wide: boolean }) {
  const { control } = useFormContext<ProductEditFormValues>();
  return (
    <FormField
      control={control}
      name="active"
      render={({ field }) => (
        <FormItem className={cn(ITEM, wide && "sm:col-span-2")}>
          <FormLabel>Estado</FormLabel>
          <div className="flex flex-wrap items-center gap-2">
            {([true, false] as const).map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={field.value === value}
                onClick={() => field.onChange(value)}
                className={cn(
                  "h-9 rounded-full border px-3.5 text-[13px] font-bold transition-colors md:h-8",
                  field.value === value ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card"
                )}
              >
                {value ? "Activo" : "Inactivo"}
              </button>
            ))}
            <span className="text-xs text-muted-foreground">
              {field.value ? "Se ve en la tienda" : "No se ve en la tienda"}
            </span>
          </div>
        </FormItem>
      )}
    />
  );
}

export function SizesSection({ mode, isSet }: { mode: "new" | "edit"; isSet: boolean }) {
  const { control } = useFormContext<ProductBaseValues>();
  const madeToOrder = useWatch({ control, name: "madeToOrder" });
  const quickOnPhone = mode === "new";

  const manager = isSet ? (
    <FormField
      control={control}
      name="components"
      render={({ field }) => (
        <FormItem className="gap-1.5">
          <ComponentManager
            value={field.value}
            onChange={field.onChange}
            sizes={commonSizes}
            madeToOrder={madeToOrder}
          />
          <FormMessage />
        </FormItem>
      )}
    />
  ) : (
    <FormField
      control={control}
      name="variants"
      render={({ field }) => (
        <FormItem className="gap-1.5">
          <VariantManager
            value={field.value}
            onChange={field.onChange}
            sizes={commonSizes}
            madeToOrder={madeToOrder}
          />
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <Panel
      title={isSet ? "2 · Prendas del set" : "2 · Tallas y colores"}
      subtitle={
        isSet
          ? "Cada prenda lleva sus propias tallas y colores."
          : "Una fila por talla; agrega otra si la misma talla va en otro color."
      }
    >
      <FormField
        control={control}
        name="madeToOrder"
        render={({ field }) => (
          <FormItem className="gap-0.5">
            <Label className="text-[13px] font-semibold">
              <Checkbox checked={field.value} onCheckedChange={field.onChange} />
              Vender sobre pedido (sin inventario)
            </Label>
            <p className="pl-6 text-xs leading-snug text-muted-foreground">
              No se lleva stock: se vende hasta que marques una talla como agotada.
            </p>
          </FormItem>
        )}
      />

      {quickOnPhone && (
        <div className="flex flex-col gap-3 md:hidden">
          <QuickSizes isSet={isSet} />
          <p className="text-xs text-muted-foreground">Color por talla, stock y video: desde la computadora o al editar.</p>
        </div>
      )}
      <div className={cn(quickOnPhone && "hidden md:block")}>{manager}</div>
      {quickOnPhone && <QuickSizesError isSet={isSet} />}
    </Panel>
  );
}

/** Si no queda ninguna talla en teléfono, el aviso del formulario (la tabla de escritorio no se ve ahí). */
function QuickSizesError({ isSet }: { isSet: boolean }) {
  const { control } = useFormContext<ProductBaseValues>();
  return (
    <FormField
      control={control}
      name={isSet ? "components" : "variants"}
      render={() => (
        <FormItem className="md:hidden">
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Las tallas de siempre como botones: encendida = existe, apagada = no se ofrece. */
function QuickSizes({ isSet }: { isSet: boolean }) {
  const { control, setValue } = useFormContext<ProductBaseValues>();
  const variants = useWatch({ control, name: "variants" });
  const components = useWatch({ control, name: "components" });

  type Rows = ProductBaseValues["variants"];
  const groups: { label: string; rows: Rows; save: (rows: Rows) => void }[] = isSet
    ? components.map((component, index) => ({
        label: component.name.trim() || `Prenda ${index + 1}`,
        rows: component.variants,
        save: (rows) =>
          setValue(`components.${index}.variants`, rows, { shouldDirty: true, shouldValidate: true }),
      }))
    : [
        {
          label: "Tallas",
          rows: variants,
          save: (rows) => setValue("variants", rows, { shouldDirty: true, shouldValidate: true }),
        },
      ];

  function toggle(group: (typeof groups)[number], size: string) {
    const on = group.rows.some((row) => row.size === size);
    if (on) {
      group.save(group.rows.filter((row) => row.size !== size));
      return;
    }
    const next = [...group.rows, { size, color: "", stock: 0, soldOut: false }];
    // Siempre en el orden de siempre (XS, S, M, L), no en el que se tocaron.
    next.sort((a, b) => commonSizes.indexOf(a.size) - commonSizes.indexOf(b.size));
    group.save(next);
  }

  return (
    <div className="flex flex-col gap-2.5">
      {groups.map((group, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold">{group.label}</span>
          <div className="flex flex-wrap gap-2">
            {commonSizes.map((size) => {
              const on = group.rows.some((row) => row.size === size);
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(group, size)}
                  className={cn(
                    "h-10 min-w-12 rounded-[10px] border-2 px-3 text-sm font-extrabold transition-colors",
                    on
                      ? "border-primary bg-chip-plum text-chip-plum-fg"
                      : "border-line bg-card text-muted-foreground"
                  )}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
