import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StatusChip } from "@/components/ui/status-chip";
import { cn } from "@/lib/utils";

/**
 * Una de las cuatro tarjetas de «Esto es lo que toca hoy»: cuántas cosas
 * esperan, por qué, y a dónde ir a resolverlas. Toda la tarjeta es el enlace.
 * `count` es `null` mientras se calcula. En teléfono se queda con la línea
 * corta (`shortNote`) y sin el texto del enlace, para que entren dos por fila.
 */
export function PendingCard({
  href,
  title,
  count,
  note,
  shortNote,
  cta,
  alertChip,
  hot = false,
}: {
  href: string;
  title: string;
  count: number | null;
  note: string;
  shortNote: string;
  cta: string;
  /** Aviso rojo junto al título, p. ej. «1 atrasado». */
  alertChip?: string;
  /** Pinta el número en rojo: hay algo urgente aquí. */
  hot?: boolean;
}) {
  const empty = count === 0;
  return (
    <Link
      href={href}
      className="group/card flex min-w-0 flex-col gap-1 rounded-2xl border border-border bg-card px-3.5 py-3 transition-shadow hover:shadow-md md:px-4 md:py-3.5"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-[13px] leading-snug font-bold">{title}</span>
        <ChevronRight
          className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover/card:translate-x-0.5 md:hidden"
          aria-hidden="true"
        />
      </span>
      <span className="flex items-end justify-between gap-2">
        <span
          className={cn(
            "text-3xl leading-none font-black tracking-tight tabular-nums md:text-4xl",
            hot && !empty ? "text-chip-red-fg" : empty ? "text-muted-foreground/60" : ""
          )}
        >
          {count ?? "—"}
        </span>
        {alertChip && (
          <StatusChip tone="red" className="px-2 py-0.5 text-xs">
            {alertChip}
          </StatusChip>
        )}
      </span>
      <span className="text-xs leading-snug text-muted-foreground">
        <span className="md:hidden">{shortNote}</span>
        <span className="hidden md:inline">{note}</span>
      </span>
      <span className="mt-auto hidden pt-1 text-[13px] font-bold text-primary group-hover/card:underline md:block">
        {cta} →
      </span>
    </Link>
  );
}
