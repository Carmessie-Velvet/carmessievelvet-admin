/**
 * `GET`/`PUT /api/v1/size-guide` — la guía de tallas de la tienda (medidas en
 * centímetros). Es lo que el asistente de WhatsApp le contesta a una clienta
 * que pregunta por medidas. Cada prenda trae solo las medidas que le aplican:
 * corset y bustier, pecho; falda, cintura y cadera; pantalón, además el largo.
 */
export type SizeGuideGarment = "CORSET" | "SKIRT" | "PANTS";

export type SizeGuideField = "chestCm" | "waistCm" | "hipCm" | "lengthCm";

export interface ApiSizeGuideSize {
  size: string;
  chestCm: number | null;
  waistCm: number | null;
  hipCm: number | null;
  lengthCm: number | null;
}

export interface ApiSizeGuideTable {
  garment: SizeGuideGarment;
  /** Aclaración que va debajo de la tabla; `null` si no hay. */
  note: string | null;
  sizes: ApiSizeGuideSize[];
}

export interface ApiSizeGuide {
  tables: ApiSizeGuideTable[];
}

/** Lo que se manda al guardar: las mismas tablas, sin las medidas que la prenda no lleva. */
export interface UpdateSizeGuidePayload {
  tables: {
    garment: SizeGuideGarment;
    note: string | null;
    sizes: { size: string; chestCm?: number; waistCm?: number; hipCm?: number; lengthCm?: number }[];
  }[];
}
