import { cn } from "@/lib/utils";

/**
 * Encabezado común de todas las pantallas del panel (rediseño 2026-12):
 * título grande, una línea de apoyo y, a la derecha, las acciones de la
 * pantalla. En teléfono las acciones pasan debajo del título.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  actionsClassName,
  className,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** Para esconder o acomodar el grupo de acciones según el tamaño de pantalla. */
  actionsClassName?: string;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-center justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="text-[26px] font-black tracking-[-0.02em] md:text-3xl">{title}</h1>
        {subtitle && <div className="mt-0.5 text-[13px] text-muted-foreground">{subtitle}</div>}
      </div>
      {actions && <div className={cn("flex flex-wrap items-center gap-2", actionsClassName)}>{actions}</div>}
    </header>
  );
}
