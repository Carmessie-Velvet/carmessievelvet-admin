"use client";

import Image from "next/image";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { totalAttention, usePanelCounts } from "@/context/panel-counts-context";
import { isNavItemVisible } from "@/lib/nav-access";

/**
 * Franja de arriba en teléfono: el logo y la campana. La campana lleva a
 * «Avisos» (todo lo que espera al equipo: mensajes, comprobantes, devoluciones…)
 * y muestra el punto rojo mientras haya algo. En escritorio ese aviso vive en
 * el menú lateral. Un rol sin nada que avisar (Marketing) no ve la campana.
 */
export function MobileHeader() {
  const counts = usePanelCounts();
  const { user } = useAuth();
  const total = totalAttention(counts);
  const hasNew = total > 0;
  const showBell = isNavItemVisible("/avisos", user?.roles ?? []);

  return (
    <header className="flex h-(--mobile-header-h) shrink-0 items-center justify-between bg-sidebar px-4 md:hidden">
      <Image
        src="/brand/carmessie-mark-white.png"
        alt="Carmessie Velvet"
        width={1600}
        height={276}
        className="h-auto w-32"
      />
      {showBell && (
        <Link
          href="/avisos"
          aria-label={hasNew ? `Avisos: ${total} ${total === 1 ? "pendiente" : "pendientes"}` : "Avisos: nada nuevo"}
          className="relative flex size-11 items-center justify-center rounded-xl bg-sidebar-accent text-white outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <Bell className="size-5" aria-hidden="true" />
          {hasNew && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ff6a5e] px-1 text-[11px] font-bold text-white">
              {total > 99 ? "99+" : total}
            </span>
          )}
        </Link>
      )}
    </header>
  );
}
