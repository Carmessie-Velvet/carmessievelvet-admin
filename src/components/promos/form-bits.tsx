import { cn } from "@/lib/utils";

/** Alto de los campos de los formularios de promociones: cómodo en teléfono, compacto en pantalla ancha. */
export const FIELD = "h-10 md:h-9";
export const ITEM = "gap-1.5";
/** Lo mismo para un `SelectTrigger`, que trae su propio alto (`data-[size=default]:h-8`) y le gana a `FIELD`. */
export const FIELD_SELECT = "data-[size=default]:h-10 md:data-[size=default]:h-9";

/** Lo que va en gris al lado de una etiqueta: «(opcional)», «(mínimo 3 letras)». */
export function Hint({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-normal text-muted-foreground", className)}>{children}</span>;
}
