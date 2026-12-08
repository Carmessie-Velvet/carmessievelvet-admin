import type { ProductBaseValues } from "@/lib/product-schema";

export interface ChecklistItem {
  key: string;
  /** Cómo se llama en la lista de pendientes: «Nombre», «Una foto»… */
  label: string;
  ok: boolean;
}

export interface ProductChecklist {
  items: ChecklistItem[];
  missing: ChecklistItem[];
}

/**
 * Lo mínimo que necesita un producto para poder guardarse bien. Es el mismo
 * criterio del formulario (nombre, precio, descripción…), puesto en una lista
 * para que se vea de un vistazo qué falta.
 */
export function buildProductChecklist(
  values: Pick<ProductBaseValues, "name" | "price" | "description" | "categoryId" | "variants" | "components">,
  options: { isSet: boolean; photoCount: number }
): ProductChecklist {
  const { isSet, photoCount } = options;
  const garmentsOk =
    values.components.length >= 2 &&
    values.components.every((component) => component.name.trim() !== "" && component.variants.length > 0);

  const items: ChecklistItem[] = [
    { key: "name", label: "Nombre", ok: values.name.trim().length >= 3 },
    { key: "price", label: "Precio", ok: Number(values.price) > 0 },
    { key: "category", label: "Categoría", ok: values.categoryId !== "" },
    { key: "description", label: "Descripción", ok: values.description.trim().length >= 10 },
    { key: "photo", label: "Al menos una foto", ok: photoCount > 0 },
    isSet
      ? { key: "sizes", label: "Dos prendas con tallas", ok: garmentsOk }
      : { key: "sizes", label: "Al menos una talla", ok: values.variants.length > 0 },
  ];

  return { items, missing: items.filter((item) => !item.ok) };
}
