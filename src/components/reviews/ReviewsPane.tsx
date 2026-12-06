"use client";

import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, MessageSquareQuote, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { testimonialService } from "@/services/testimonial-service";
import { ApiError } from "@/lib/api-client";
import { reviewDay, reviewsLine } from "@/lib/escaparate-view";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { cn } from "@/lib/utils";
import type { ApiTestimonial } from "@/types/testimonials";

function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-px" role="img" aria-label={`${rating} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("size-3.5", n <= rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground/30")} />
      ))}
    </span>
  );
}

/**
 * Las reseñas que salen en el inicio de la tienda, debajo del banner. A la
 * izquierda la lista (con el comentario completo, sin cortarlo); a la derecha
 * el formulario, siempre a la vista en pantalla ancha. En teléfono se abre con
 * el botón «Nueva reseña». Las escribe el equipo: la compradora todavía no
 * puede mandarlas desde la tienda.
 */
export function ReviewsPane({
  reviews,
  onUpsert,
  onRemove,
}: {
  reviews: ApiTestimonial[];
  onUpsert: (review: ApiTestimonial) => void;
  onRemove: (id: string) => void;
}) {
  const { confirm } = useConfirmDialog();
  /** `null` = no hay nada abierto (en pantalla ancha se ve «nueva»); `id: null` = nueva. */
  const [formTarget, setFormTarget] = useState<{ id: string | null } | null>(null);
  /** Para que el formulario vuelva a empezar limpio al cerrarlo o al guardar. */
  const [formKey, setFormKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const sorted = useMemo(() => [...reviews].sort((a, b) => b.commentedAt.localeCompare(a.commentedAt)), [reviews]);
  const editing = formTarget?.id ? (reviews.find((r) => r.id === formTarget.id) ?? null) : null;
  const visibleCount = reviews.filter((r) => r.visible).length;

  function closeForm() {
    setFormTarget(null);
    setFormKey((k) => k + 1);
  }

  function openForm(id: string | null) {
    setFormTarget({ id });
    setFormKey((k) => k + 1);
    // En teléfono el formulario queda arriba de la lista: se lleva la vista hasta él.
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  async function toggleVisibility(review: ApiTestimonial) {
    setBusyId(review.id);
    try {
      onUpsert(await testimonialService.setVisibility(review.id, !review.visible));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo actualizar.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(review: ApiTestimonial) {
    const ok = await confirm({
      title: `¿Eliminar la reseña de ${review.customerName}?`,
      description: "Deja de salir en la tienda y no se puede recuperar desde el admin.",
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;

    setBusyId(review.id);
    try {
      await testimonialService.deleteTestimonial(review.id);
      onRemove(review.id);
      if (formTarget?.id === review.id) closeForm();
      toast.success("Reseña eliminada.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo eliminar.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-3.5 md:gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
      <div ref={formRef} className={cn("order-1 scroll-mt-4 lg:sticky lg:top-6 lg:order-2", formTarget ? "block" : "hidden lg:block")}>
        <ReviewForm
          key={`${formTarget?.id ?? "new"}-${formKey}`}
          review={editing}
          onClose={closeForm}
          onSaved={(saved) => {
            onUpsert(saved);
            closeForm();
          }}
        />
      </div>

      <div className="order-2 flex min-w-0 flex-col gap-2.5 lg:order-1">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-muted-foreground">{reviewsLine(reviews.length, visibleCount)}</p>
          {/* Con el formulario abierto, su propio «Cerrar» ya está arriba: no se repite aquí. */}
          {!formTarget && (
            <Button type="button" className="h-9 gap-1.5 px-3 text-[13px] md:h-8 lg:hidden" onClick={() => openForm(null)}>
              <Plus className="size-4" aria-hidden="true" />
              Nueva reseña
            </Button>
          )}
        </div>

        {sorted.length === 0 ? (
          <Card className="items-center gap-2 px-6 py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <MessageSquareQuote className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-bold">Todavía no hay reseñas.</p>
            <p className="text-[13px] text-muted-foreground">Escribe la primera con el formulario.</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-2">
            {sorted.map((review) => (
              <li
                key={review.id}
                className={cn(
                  "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 rounded-2xl border bg-card px-3.5 py-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:px-4",
                  formTarget?.id === review.id ? "border-primary ring-1 ring-primary" : "border-border"
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-black">
                    {review.customerName}
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">· {reviewDay(review.commentedAt)}</span>
                  </p>
                  <Stars rating={review.rating} />
                </div>

                <StatusChip tone={review.visible ? "green" : "neutral"} className="px-2.5 py-0.5 text-xs">
                  {review.visible ? "Visible" : "Oculta"}
                </StatusChip>

                <p className={cn("col-span-2 text-[13px] leading-snug whitespace-pre-line md:col-span-3 md:row-start-2", !review.visible && "text-muted-foreground")}>
                  {review.comment}
                </p>

                <div className="col-span-2 flex items-center gap-1.5 border-t border-border pt-2 md:col-span-1 md:col-start-3 md:row-start-1 md:border-t-0 md:pt-0">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 gap-1.5 px-3 text-[13px] md:h-8"
                    disabled={busyId === review.id}
                    onClick={() => void toggleVisibility(review)}
                    aria-label={`${review.visible ? "Ocultar" : "Mostrar"} la reseña de ${review.customerName}`}
                  >
                    {review.visible ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
                    {review.visible ? "Ocultar" : "Mostrar"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 gap-1.5 px-2.5 text-[13px] md:size-8 md:px-0"
                    onClick={() => openForm(review.id)}
                    aria-label={`Editar la reseña de ${review.customerName}`}
                    title="Editar"
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    <span className="md:sr-only">Editar</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 gap-1.5 px-2.5 text-[13px] md:size-8 md:px-0"
                    disabled={busyId === review.id}
                    onClick={() => void handleDelete(review)}
                    aria-label={`Eliminar la reseña de ${review.customerName}`}
                    title="Eliminar"
                  >
                    <Trash2 className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    <span className="md:sr-only">Eliminar</span>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <p className="text-xs text-muted-foreground">Las reseñas las escribe tu equipo; la compradora todavía no puede mandarlas desde la tienda.</p>
      </div>
    </div>
  );
}
