import type {
  ApiSizeGuide,
  SizeGuideField,
  SizeGuideGarment,
  UpdateSizeGuidePayload,
} from "@/types/size-guide";

/** Las medidas de cada prenda, en el orden en que se muestran. Lo mismo que exige la API. */
export const GARMENTS: {
  garment: SizeGuideGarment;
  title: string;
  hint: string;
  fields: { field: SizeGuideField; label: string }[];
}[] = [
  {
    garment: "CORSET",
    title: "Corset y bustier",
    hint: "Solo se mide el pecho.",
    fields: [{ field: "chestCm", label: "Pecho" }],
  },
  {
    garment: "SKIRT",
    title: "Faldas",
    hint: "Cintura y cadera.",
    fields: [
      { field: "waistCm", label: "Cintura" },
      { field: "hipCm", label: "Cadera" },
    ],
  },
  {
    garment: "PANTS",
    title: "Pantalones",
    hint: "Cintura, cadera y largo.",
    fields: [
      { field: "waistCm", label: "Cintura" },
      { field: "hipCm", label: "Cadera" },
      { field: "lengthCm", label: "Largo" },
    ],
  },
];

/** Mismo rango que valida la API: lo bastante ancho para cualquier talla y lo bastante corto para cazar un dedazo. */
export const MIN_CM = 20;
export const MAX_CM = 250;

/** La guía como se edita: todo en texto, para que un campo vacío o a medias no se convierta en 0. */
export interface GuideForm {
  [garment: string]: {
    note: string;
    sizes: { size: string; values: Partial<Record<SizeGuideField, string>> }[];
  };
}

export function formFromGuide(guide: ApiSizeGuide): GuideForm {
  const form: GuideForm = {};
  for (const table of guide.tables) {
    const fields = GARMENTS.find((g) => g.garment === table.garment)?.fields ?? [];
    form[table.garment] = {
      note: table.note ?? "",
      sizes: table.sizes.map((row) => ({
        size: row.size,
        values: Object.fromEntries(fields.map(({ field }) => [field, row[field] === null ? "" : String(row[field])])),
      })),
    };
  }
  return form;
}

/** Texto de la primera medida mal puesta, o `null` si todo está bien. */
export function firstProblem(form: GuideForm): string | null {
  for (const { garment, title, fields } of GARMENTS) {
    for (const row of form[garment]?.sizes ?? []) {
      for (const { field, label } of fields) {
        const raw = (row.values[field] ?? "").trim();
        if (!raw) return `${title}, talla ${row.size}: falta la medida de ${label.toLowerCase()}.`;
        const value = Number(raw);
        if (!Number.isInteger(value) || value < MIN_CM || value > MAX_CM) {
          return `${title}, talla ${row.size}: ${label.toLowerCase()} debe ser un número entero de ${MIN_CM} a ${MAX_CM} cm.`;
        }
      }
    }
  }
  return null;
}

export function payloadFromForm(form: GuideForm): UpdateSizeGuidePayload {
  return {
    tables: GARMENTS.filter(({ garment }) => form[garment]).map(({ garment, fields }) => ({
      garment,
      note: form[garment].note.trim() || null,
      sizes: form[garment].sizes.map((row) => ({
        size: row.size,
        ...Object.fromEntries(fields.map(({ field }) => [field, Number(row.values[field])])),
      })),
    })),
  };
}
