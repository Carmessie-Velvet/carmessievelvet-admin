"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/configuracion", label: "Tienda y horario" },
  { href: "/envios-automatizados", label: "Envíos y guías" },
  { href: "/guia-de-tallas", label: "Guía de tallas" },
  { href: "/usuarios", label: "Equipo y roles" },
] as const;

/**
 * El encabezado de las pantallas de Ajustes (rediseño 2026-12): el mismo
 * título y, debajo, las pestañas para pasar de una a otra. Cada pestaña es su
 * propia dirección (no un estado dentro de una pantalla), así que los enlaces
 * de siempre — `/usuarios`, `/envios-automatizados` — siguen funcionando.
 */
export function SettingsHeader({
  subtitle,
  actions,
}: {
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-3">
      <PageHeader title="Ajustes" subtitle={subtitle} actions={actions} />
      <nav aria-label="Secciones de ajustes" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:gap-2 md:overflow-visible md:px-0">
        {TABS.map((tab) => {
          const on = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
                on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
