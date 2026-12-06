"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ImageIcon, Loader2 } from "lucide-react";
import { heroService } from "@/services/hero-service";
import { catalogService } from "@/services/catalog-service";
import { testimonialService } from "@/services/testimonial-service";
import { ApiError } from "@/lib/api-client";
import { PageHeader } from "@/components/layout/PageHeader";
import { TabPills } from "@/components/layout/TabPills";
import { HeroEditor } from "@/components/hero/HeroEditor";
import { HeroList } from "@/components/hero/HeroList";
import { VideoHelp } from "@/components/hero/VideoHelp";
import { VideoHelpButton } from "@/components/hero/HeroMedia";
import { ReviewsPane } from "@/components/reviews/ReviewsPane";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApiCategory } from "@/types/catalog";
import type { ApiHero, HeroSection } from "@/types/hero";
import type { ApiTestimonial } from "@/types/testimonials";

type Tab = "portada" | "banner" | "resenas";

const TAB_FROM_QUERY: Record<string, Tab> = { banner: "banner", resenas: "resenas" };

/** Una pieza nueva: una portada nace con todo apagado (ver `handleCreate`); un banner, vacío. */
const NEW_LABEL: Record<HeroSection, string> = { MAIN: "Nueva portada", BANNER: "Nuevo banner" };

function byOrder(list: ApiHero[]): ApiHero[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Portada y reseñas (rediseño 2026-12): lo que se ve al entrar a la tienda en
 * una sola pantalla, con pestañas en el mismo orden en que salen allá — la
 * portada, el banner y, más abajo, las reseñas. En Portada y Banner, la lista
 * de piezas a la izquierda y el editor a la derecha (en teléfono, una tira
 * arriba del editor). Reemplaza a las pantallas sueltas de Inicio, Banner y
 * Testimonios; sus enlaces viejos llevan a la pestaña que corresponde.
 */
export default function ShowcasePage() {
  return (
    <Suspense fallback={null}>
      <Showcase />
    </Suspense>
  );
}

function Showcase() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>(TAB_FROM_QUERY[searchParams.get("tab") ?? ""] ?? "portada");
  const [heroes, setHeroes] = useState<ApiHero[] | null>(null);
  const [banners, setBanners] = useState<ApiHero[] | null>(null);
  const [reviews, setReviews] = useState<ApiTestimonial[] | null>(null);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ MAIN: string | null; BANNER: string | null }>({ MAIN: null, BANNER: null });
  const [creating, setCreating] = useState<HeroSection | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      heroService.getHeroes("MAIN"),
      heroService.getHeroes("BANNER"),
      testimonialService.getTestimonials(),
      // Sin categorías solo faltan las sugerencias de ruta del botón; el resto se sigue editando.
      catalogService.getCategories().catch(() => [] as ApiCategory[]),
    ])
      .then(([loadedHeroes, loadedBanners, loadedReviews, loadedCategories]) => {
        if (cancelled) return;
        const mainSorted = byOrder(loadedHeroes);
        const bannersSorted = byOrder(loadedBanners);
        setHeroes(mainSorted);
        setBanners(bannersSorted);
        setReviews(loadedReviews.items);
        setCategories(loadedCategories);
        setSelected({ MAIN: mainSorted[0]?.id ?? null, BANNER: bannersSorted[0]?.id ?? null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError("No se pudo cargar la portada y las reseñas.");
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  const listFor = (section: HeroSection) => (section === "MAIN" ? heroes : banners);
  const setListFor = (section: HeroSection) => (section === "MAIN" ? setHeroes : setBanners);

  function upsertHero(updated: ApiHero) {
    setListFor(updated.section)((prev) => byOrder(prev?.some((h) => h.id === updated.id) ? prev.map((h) => (h.id === updated.id ? updated : h)) : [...(prev ?? []), updated]));
  }

  function removeHero(section: HeroSection, id: string) {
    const rest = (listFor(section) ?? []).filter((h) => h.id !== id);
    setListFor(section)(rest);
    setSelected((prev) => ({ ...prev, [section]: rest[0]?.id ?? null }));
  }

  async function handleCreate(section: HeroSection) {
    setCreating(section);
    try {
      // `showTitle`/`showContent`/`showButton` nacen en `true` en la API, pero una portada
      // nueva no tiene texto todavía y mandarla vacía da 400 («showTitle requires title»):
      // se apagan hasta que se escriba algo. Un banner no lleva texto; la API solo pide la sección.
      const created = await heroService.createHero(
        section === "MAIN" ? { showTitle: false, showContent: false, showButton: false } : { section: "BANNER" }
      );
      upsertHero(created);
      setSelected((prev) => ({ ...prev, [section]: created.id }));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : `No se pudo crear ${section === "MAIN" ? "la portada" : "el banner"}.`);
    } finally {
      setCreating(null);
    }
  }

  const loading = !error && (!heroes || !banners || !reviews);
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "portada", label: "Portada", count: heroes?.length ?? 0 },
    { key: "banner", label: "Banner", count: banners?.length ?? 0 },
    { key: "resenas", label: "Reseñas", count: reviews?.length ?? 0 },
  ];
  const section: HeroSection | null = tab === "portada" ? "MAIN" : tab === "banner" ? "BANNER" : null;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 md:gap-4">
      <PageHeader
        title="Portada y reseñas"
        subtitle="En el inicio de la tienda salen en este orden: portada, banner y, más abajo, reseñas."
        // En teléfono la ayuda va dentro del editor, junto a los videos (ahorra una fila aquí arriba).
        actions={section && <VideoHelpButton onClick={() => setHelpOpen(true)} />}
        actionsClassName="max-md:hidden"
      />

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {heroes && banners && reviews && (
        <>
          <TabPills tabs={tabs} value={tab} onChange={setTab} />

          {section && (
            <PiecesTab
              key={section}
              section={section}
              pieces={listFor(section) ?? []}
              selectedId={selected[section]}
              categories={categories}
              creating={creating === section}
              onSelect={(id) => setSelected((prev) => ({ ...prev, [section]: id }))}
              onHelp={() => setHelpOpen(true)}
              onCreate={() => handleCreate(section)}
              onChange={upsertHero}
              onDeleted={(id) => removeHero(section, id)}
            />
          )}

          {tab === "resenas" && (
            <ReviewsPane
              reviews={reviews}
              onUpsert={(saved) => setReviews((prev) => (prev?.some((r) => r.id === saved.id) ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...(prev ?? [])]))}
              onRemove={(id) => setReviews((prev) => prev?.filter((r) => r.id !== id) ?? prev)}
            />
          )}
        </>
      )}

      <VideoHelp open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}

function PiecesTab({
  section,
  pieces,
  selectedId,
  categories,
  creating,
  onSelect,
  onHelp,
  onCreate,
  onChange,
  onDeleted,
}: {
  section: HeroSection;
  pieces: ApiHero[];
  selectedId: string | null;
  categories: ApiCategory[];
  creating: boolean;
  onSelect: (id: string) => void;
  onHelp: () => void;
  onCreate: () => void;
  onChange: (hero: ApiHero) => void;
  onDeleted: (id: string) => void;
}) {
  const current = pieces.find((p) => p.id === selectedId) ?? pieces[0] ?? null;

  if (pieces.length === 0) {
    const noun = section === "MAIN" ? "portadas" : "banners";
    return (
      <Card className="items-center gap-2 px-6 py-10 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <ImageIcon className="size-5" aria-hidden="true" />
        </span>
        <p className="text-sm font-bold">Todavía no hay {noun}.</p>
        <p className="text-[13px] text-muted-foreground">
          {section === "MAIN" ? "Mientras no actives una, la tienda muestra su portada de siempre." : "Mientras no actives uno, la tienda muestra su banner de siempre."}
        </p>
        <Button type="button" className="mt-1 h-9 gap-1.5 md:h-8" disabled={creating} onClick={onCreate}>
          {creating && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          {NEW_LABEL[section]}
        </Button>
      </Card>
    );
  }

  return (
    <div className="grid gap-3.5 md:gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0 lg:sticky lg:top-6">
        <HeroList heroes={pieces} selectedId={current?.id ?? null} onSelect={onSelect} onCreate={onCreate} creating={creating} newLabel={NEW_LABEL[section]} />
      </div>
      <div className="min-w-0">
        {current && <HeroEditor key={current.id} hero={current} categories={categories} onChange={onChange} onDeleted={() => onDeleted(current.id)} onHelp={onHelp} />}
      </div>
    </div>
  );
}
