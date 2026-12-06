"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Star, X } from "lucide-react";
import { testimonialService } from "@/services/testimonial-service";
import { ApiError } from "@/lib/api-client";
import { Panel } from "@/components/today/panels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { FIELD, Hint, ITEM } from "@/components/promos/form-bits";
import { cn } from "@/lib/utils";
import type { ApiTestimonial } from "@/types/testimonials";

const reviewFormSchema = z.object({
  customerName: z.string().trim().min(1, "Escribe el nombre de la clienta").max(120, "Máximo 120 caracteres"),
  comment: z.string().trim().min(1, "Escribe el comentario").max(2000, "Máximo 2000 caracteres"),
  rating: z.number().int().min(1).max(5),
  commentedAt: z.string().min(1, "Elige una fecha"),
});

type ReviewFormValues = z.infer<typeof reviewFormSchema>;

/** Hoy, como `YYYY-MM-DD` (el mismo formato que espera la API). */
function todayIso(): string {
  return new Date().toLocaleDateString("en-CA");
}

function initialValues(review: ApiTestimonial | null): ReviewFormValues {
  return review
    ? { customerName: review.customerName, comment: review.comment, rating: review.rating, commentedAt: review.commentedAt }
    : { customerName: "", comment: "", rating: 5, commentedAt: todayIso() };
}

/** De 1 a 5 estrellas, con un clic. Sin opción de «sin calificación»: la API siempre guarda una. */
function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Calificación" className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === value}
          onClick={() => onChange(n)}
          aria-label={`${n} ${n === 1 ? "estrella" : "estrellas"}`}
          className="-m-1 flex size-10 items-center justify-center md:m-0 md:size-8"
        >
          <Star className={cn("size-6 transition-colors md:size-5", n <= value ? "fill-amber-500 text-amber-500" : "text-muted-foreground/40")} />
        </button>
      ))}
    </div>
  );
}

/**
 * Crear o editar una reseña. Las escribe el equipo, tal cual las dijo la
 * clienta: nombre, fecha, comentario y estrellas. La compradora todavía no
 * puede mandarlas desde la tienda.
 */
export function ReviewForm({
  review,
  onClose,
  onSaved,
}: {
  /** La reseña que se edita; `null` = una nueva. */
  review: ApiTestimonial | null;
  onClose: () => void;
  onSaved: (saved: ApiTestimonial) => void;
}) {
  const editing = review !== null;
  const form = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: initialValues(review),
  });
  const rating = useWatch({ control: form.control, name: "rating" });

  async function onSubmit(values: ReviewFormValues) {
    try {
      const saved = review
        ? await testimonialService.updateTestimonial(review.id, values)
        : await testimonialService.createTestimonial(values);
      toast.success(editing ? "Reseña actualizada." : "Reseña creada.");
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar la reseña.");
    }
  }

  return (
    <Panel
      title={editing ? `Editar la reseña de ${review.customerName}` : "Nueva reseña"}
      subtitle="Escríbela tal cual la dijo la clienta."
      action={
        <Button type="button" variant="ghost" className="h-8 gap-1 px-2 text-[13px]" onClick={onClose}>
          <X className="size-3.5" aria-hidden="true" />
          Cerrar
        </Button>
      }
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_9.5rem] lg:grid-cols-1 xl:grid-cols-[minmax(0,1fr)_9.5rem]">
            <FormField
              control={form.control}
              name="customerName"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>Nombre de la clienta</FormLabel>
                  <FormControl>
                    <Input className={FIELD} placeholder="Ej. María González" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="commentedAt"
              render={({ field }) => (
                <FormItem className={ITEM}>
                  <FormLabel>Fecha</FormLabel>
                  <FormControl>
                    <Input className={FIELD} type="date" max={todayIso()} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="comment"
            render={({ field }) => (
              <FormItem className={ITEM}>
                <FormLabel>
                  Comentario <Hint>(hasta 2000 letras)</Hint>
                </FormLabel>
                <FormControl>
                  <Textarea rows={4} className="min-h-24" placeholder="Excelente calidad y envío muy rápido…" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className={cn(ITEM, "flex flex-col")}>
            <span className="text-sm leading-none font-medium">Calificación</span>
            <StarPicker value={rating} onChange={(v) => form.setValue("rating", v, { shouldDirty: true })} />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            {editing && (
              <Button type="button" variant="outline" className="h-9 md:h-8" onClick={onClose}>
                Cancelar
              </Button>
            )}
            <Button type="submit" className="h-9 md:h-8" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Guardando…" : editing ? "Guardar cambios" : "Crear reseña"}
            </Button>
          </div>
        </form>
      </Form>
    </Panel>
  );
}
