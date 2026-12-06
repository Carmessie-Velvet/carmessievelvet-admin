"use client";

import Link from "next/link";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Piezas chicas que comparten las secciones de «Hoy»: una tarjeta con su
 * título, enlaces de texto y los números del negocio. Todo en la escala
 * compacta del rediseño (nada de tarjetas altas con un solo número).
 */

/** La tarjeta de siempre de «Hoy»: título, una línea de apoyo y, a la derecha, un enlace. */
export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("gap-3 px-4 py-3.5 md:px-5 md:py-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm leading-snug font-black">{title}</h3>
          {subtitle && <p className="text-xs leading-snug text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** «Ver órdenes →»: el enlace de texto de la esquina de una tarjeta. */
export function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="shrink-0 text-xs font-bold whitespace-nowrap text-primary hover:underline">
      {children} →
    </Link>
  );
}

/** El título de un tema de «Cómo va el negocio»: «Ventas», «Productos»… */
export function SectionHead({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="px-0.5 pt-1">
      <h2 className="text-base font-black tracking-tight">{title}</h2>
      <p className="text-xs text-muted-foreground">{subtitle}</p>
    </div>
  );
}

/** El mensaje corto de «no hay nada en este periodo». */
export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="py-1 text-[13px] text-muted-foreground">{children}</p>;
}

/** ▲ 12% / ▼ 4% frente al periodo anterior; verde si sube, rojo si baja. */
export function ChangeBadge({ changePct }: { changePct: number | null }) {
  if (changePct === null) {
    return <span className="text-[11px] text-muted-foreground">sin periodo anterior</span>;
  }
  const isFlat = changePct === 0;
  const isUp = changePct > 0;
  const Icon = isFlat ? Minus : isUp ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-bold",
        isFlat ? "text-muted-foreground" : isUp ? "text-chip-green-fg" : "text-chip-red-fg"
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {Math.abs(changePct)}%
    </span>
  );
}

/** Un número con su etiqueta, en una caja chica — para los resúmenes de catálogo, envíos y reembolsos. */
export function MiniStat({
  label,
  value,
  tone = "neutral",
  href,
  extra,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "neutral" | "alert" | "soft";
  href?: string;
  extra?: React.ReactNode;
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className={cn("text-[11px] font-semibold md:text-xs", tone === "alert" ? "text-chip-red-fg" : "text-muted-foreground")}>
          {label}
        </span>
        {extra}
      </span>
      <span className={cn("text-lg font-black tracking-tight tabular-nums md:text-xl", tone === "alert" && "text-chip-red-fg")}>
        {value}
      </span>
    </>
  );
  const classes = cn(
    "flex min-w-0 flex-col gap-0.5 rounded-xl px-3 py-2",
    tone === "alert" ? "bg-chip-red" : "bg-muted/60",
    href && tone !== "alert" && "transition-colors hover:bg-muted"
  );
  return href ? (
    <Link href={href} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
