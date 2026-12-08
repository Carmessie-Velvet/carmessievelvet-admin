"use client";

import Image from "next/image";
import Link from "next/link";
import { Bell } from "lucide-react";
import { usePanelCounts } from "@/context/panel-counts-context";

/**
 * Franja de arriba en teléfono: el logo y la campana. La campana lleva a
 * Devoluciones y muestra el punto rojo cuando hay alguna por responder (en
 * escritorio ese aviso vive en el menú lateral).
 */
export function MobileHeader() {
  const { pendingReturns } = usePanelCounts();
  const hasNew = pendingReturns > 0;

  return (
    <header className="flex items-center justify-between bg-sidebar px-4 py-3 md:hidden">
      <Image
        src="/brand/carmessie-mark-white.png"
        alt="Carmessie Velvet"
        width={1600}
        height={276}
        className="h-auto w-32"
      />
      <Link
        href="/devoluciones"
        aria-label={hasNew ? `Avisos: ${pendingReturns} devoluciones por responder` : "Avisos: nada nuevo"}
        className="relative flex size-11 items-center justify-center rounded-xl bg-sidebar-accent text-white outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        <Bell className="size-5" aria-hidden="true" />
        {hasNew && <span className="absolute top-2 right-2.5 size-2.5 rounded-full bg-[#ff6a5e]" />}
      </Link>
    </header>
  );
}
