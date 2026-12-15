"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { usePanelCounts } from "@/context/panel-counts-context";
import { isNavItemVisible } from "@/lib/nav-access";
import { navBadge } from "@/lib/nav-badges";
import { isNavItemActive, MOBILE_TAB_KEYS, PANEL_NAV } from "@/lib/panel-nav";
import { cn } from "@/lib/utils";

/**
 * Barra de abajo en teléfono: Hoy, Órdenes, Mensajes, Producción y «Más»
 * (donde viven todas las demás pantallas, Devoluciones incluida). Cada rol ve
 * solo las suyas — por ejemplo Atención al cliente tiene Órdenes y Mensajes.
 * «Más» lleva un punto rojo cuando hay devoluciones por responder, que ya no
 * tienen pestaña propia.
 */
export function MobileTabBar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const counts = usePanelCounts();
  const roles = user?.roles ?? [];

  const tabs = PANEL_NAV.flatMap((group) => group.items).filter(
    (item) => MOBILE_TAB_KEYS.includes(item.key) && isNavItemVisible(item.href, roles)
  );
  const moreActive = pathname === "/mas" || !tabs.some((tab) => isNavItemActive(tab, pathname));
  // Lo que vive dentro de «Más» y no puede esperar sin que nadie lo vea.
  const moreAlert = isNavItemVisible("/devoluciones", roles) && counts.pendingReturns > 0;

  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-white px-1 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
    >
      {tabs.map((tab) => {
        const active = isNavItemActive(tab, pathname);
        const { count: badge, label: badgeLabel } = navBadge(tab.key, counts);
        return (
          <TabLink key={tab.key} href={tab.href} active={active} label={tab.short}>
            <tab.icon className="size-5" aria-hidden="true" />
            {badge > 0 && (
              <span
                aria-label={`${badge} ${badgeLabel}`}
                className="absolute top-0.5 left-[calc(50%+6px)] flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c4332a] px-1 text-[11px] font-bold text-white"
              >
                {badge}
              </span>
            )}
          </TabLink>
        );
      })}
      <TabLink href="/mas" active={moreActive} label="Más">
        <MoreHorizontal className="size-5" aria-hidden="true" />
        {moreAlert && (
          <span
            role="img"
            aria-label={`${counts.pendingReturns} ${counts.pendingReturns === 1 ? "devolución" : "devoluciones"} por responder`}
            className="absolute top-1.5 left-[calc(50%+6px)] size-2.5 rounded-full bg-[#c4332a]"
          />
        )}
      </TabLink>
    </nav>
  );
}

function TabLink({
  href,
  active,
  label,
  children,
}: {
  href: string;
  active: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-primary",
        active ? "font-extrabold text-primary" : "font-semibold text-muted-foreground"
      )}
    >
      {children}
      {label}
    </Link>
  );
}
