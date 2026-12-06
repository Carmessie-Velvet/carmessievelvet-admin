import { cn } from "@/lib/utils";

/** Alto de los campos de los formularios de promociones: cómodo en teléfono, compacto en pantalla ancha. */
export const FIELD = "h-10 md:h-9";
export const ITEM = "gap-1.5";

/** Lo que va en gris al lado de una etiqueta: «(opcional)», «(mínimo 3 letras)». */
export function Hint({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-normal text-muted-foreground", className)}>{children}</span>;
}
