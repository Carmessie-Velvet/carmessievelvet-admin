import type { ChipTone } from "@/components/ui/status-chip";
import type { ApiHero, HeroImageVariant } from "@/types/hero";

/**
 * Cómo se cuentan la portada, el banner y las reseñas en la pantalla de
 * «Portada y reseñas»: el nombre de cada pieza en la lista, su estado y lo que
 * le falta para poder salir en la tienda. Todo en español llano.
 */

/** Los dos tamaños de pantalla de una portada o banner, con sus palabras de siempre. */
export const DEVICE_LABEL: Record<HeroImageVariant, { name: string; ratio: string; of: string }> = {
  desktop: { name: "Computadora", ratio: "16:9", of: "de computadora" },
  mobile: { name: "Teléfono", ratio: "4:5", of: "de teléfono" },
};

/** Mismo patrón que la API (`hero.dto.ts`): una ruta interna de la tienda, nunca una URL completa. */
export const INTERNAL_PATH_PATTERN = /^\/(?!\/)(?!.*:\/\/).*$/;

// La tienda no deriva los slugs de sus categorías del nombre: `CATEGORY_OVERRIDES`
// (product-service.ts de carmessievelvet-web) mapea a mano las dos categorías
// conocidas ("Corset" → "corsets", "Sets" → "sets"), porque el nombre singular
// de la API no coincide con la URL plural que el sitio ya usaba. Un slugify a
// secas daría `corset` (singular): un enlace real a una página vacía. Se repite
// aquí para que la sugerencia de ruta apunte a algo real; cualquier otra
// categoría cae al slugify genérico (con la misma salvedad de siempre: la tienda
// puede no tener todavía una página para ella).
const CATEGORY_SLUG_OVERRIDES: Record<string, string> = {
  corset: "corsets",
  sets: "sets",
};

export function categorySlug(name: string): string {
  const override = CATEGORY_SLUG_OVERRIDES[name.trim().toLowerCase()];
  if (override) return override;

  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Lo que falta para poder activarla: la API pide las dos imágenes. */
export function heroMissing(hero: ApiHero): HeroImageVariant[] {
  const missing: HeroImageVariant[] = [];
  if (!hero.imageUrl) missing.push("desktop");
  if (!hero.imageMobileUrl) missing.push("mobile");
  return missing;
}

export function heroStatus(hero: ApiHero): { label: string; tone: ChipTone } {
  if (hero.active) return { label: "Activa", tone: "green" };
  if (heroMissing(hero).length > 0) return { label: "Incompleta", tone: "amber" };
  return { label: "Inactiva", tone: "neutral" };
}

/** El nombre de una pieza en la lista: el título de la portada o «Banner 2» (según su lugar en la lista). */
export function heroName(hero: ApiHero, position: number): string {
  if (hero.section === "BANNER") return `Banner ${position}`;
  return hero.content?.trim() || hero.title?.trim() || "Sin texto todavía";
}

/** «Activa · orden 1», «Incompleta · orden 2». */
export function heroMeta(hero: ApiHero): string {
  return `${heroStatus(hero).label} · orden ${hero.sortOrder}`;
}

/** La nota de abajo de la vista previa: qué pasa con esta pieza ahora mismo. */
export function heroNote(hero: ApiHero): { text: string; tone: "ok" | "warn" | "plain" } {
  const noun = hero.section === "BANNER" ? "banner" : "portada";
  if (hero.active) return { text: `Esta ${noun} está activa: sale en la tienda.`, tone: "ok" };
  const missing = heroMissing(hero);
  if (missing.length > 0) {
    const what = missing.map((v) => `la imagen ${DEVICE_LABEL[v].of}`).join(" y ");
    return { text: `Falta ${what}: sin ${missing.length > 1 ? "ellas" : "ella"} no se puede activar.`, tone: "warn" };
  }
  return { text: `Lista para activar: todavía no sale en la tienda.`, tone: "plain" };
}

/** `2026-11-28` → `28/11/2026` (un día de calendario, sin husos horarios de por medio). */
export function reviewDay(commentedAt: string): string {
  return new Date(`${commentedAt}T00:00:00`).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** «3 reseñas · 2 visibles». */
export function reviewsLine(total: number, visible: number): string {
  if (total === 0) return "Todavía no hay reseñas.";
  const reviews = `${total} ${total === 1 ? "reseña" : "reseñas"}`;
  return `${reviews} · ${visible} ${visible === 1 ? "visible" : "visibles"} en la tienda`;
}
