"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { usePanelCounts } from "@/context/panel-counts-context";
import { useAuth } from "@/context/auth-context";
import { isNavItemVisible } from "@/lib/nav-access";
import { navBadge } from "@/lib/nav-badges";
import { isNavItemActive, PANEL_NAV } from "@/lib/panel-nav";
import { roleLabelFor } from "@/lib/role-label";
import { cn } from "@/lib/utils";

/**
 * Menú lateral de escritorio (en teléfono lo reemplaza `MobileTabBar`).
 * Tres grupos — Operación, Tienda y Negocio —, avisos rojos con lo que espera
 * al equipo (mensajes, comprobantes por validar, devoluciones) y, abajo, si la
 * tienda está abierta y la cuenta.
 * Qué ítems aparecen lo decide `lib/nav-access.ts` según los roles.
 */
export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const counts = usePanelCounts();
  const { storeStatus } = counts;
  const roles = user?.roles ?? [];

  const groups = PANEL_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => isNavItemVisible(item.href, roles)),
  })).filter((group) => group.items.length > 0);

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <aside
      aria-label="Menú principal"
      className="sticky top-0 hidden h-svh w-63 shrink-0 flex-col gap-5 overflow-y-auto bg-sidebar px-3.5 py-5 text-sidebar-foreground md:flex"
    >
      <div className="px-2.5 pt-1 pb-1.5">
        <Image
          src="/brand/carmessie-mark-white.png"
          alt="Carmessie Velvet"
          width={1600}
          height={276}
          priority
          className="h-auto w-37.5"
        />
      </div>

      <nav className="flex flex-col gap-5">
        {groups.map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            <div className="px-3 pb-1.5 text-[11px] tracking-[0.14em] text-[#c3a3b1] uppercase">
              {group.label}
            </div>
            {group.items.map((item) => {
              const active = isNavItemActive(item, pathname);
              const { count: badge, label: badgeLabel } = navBadge(item.key, counts);
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-10.5 items-center gap-2.5 rounded-[10px] px-3 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/70",
                    active
                      ? "bg-white font-bold text-primary"
                      : "font-medium text-sidebar-foreground hover:bg-sidebar-accent"
                  )}
                >
                  <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  {badge > 0 && (
                    <span
                      aria-label={`${badge} ${badgeLabel}`}
                      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#c4332a] px-1 text-xs font-bold text-white"
                    >
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-2.5">
        {storeStatus && (
          <div className="rounded-xl bg-sidebar-accent p-3">
            <div className="flex items-center gap-2 text-[13px] font-bold text-white">
              <span
                aria-hidden="true"
                className={cn("size-2 rounded-full", storeStatus.open ? "bg-[#5fd08a]" : "bg-[#f2b84b]")}
              />
              {storeStatus.open ? "Tienda abierta" : "Tienda cerrada por ahora"}
            </div>
            <div className="mt-1 text-xs text-[#d9c3cc]">
              {storeStatus.open
                ? "Las clientas pueden comprar"
                : storeStatus.opensIn
                  ? `Abre en ${storeStatus.opensIn.human}`
                  : "Sin fecha de apertura"}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <span
            aria-hidden="true"
            className="inline-flex size-8.5 shrink-0 items-center justify-center rounded-full bg-sand text-[13px] font-extrabold text-sidebar"
          >
            CV
          </span>
          <div className="min-w-0 leading-snug">
            <div className="truncate text-[13px] font-semibold text-white">Carmessie</div>
            <div className="truncate text-xs text-[#c3a3b1]" title={user?.email}>
              {roleLabelFor(roles)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="flex min-h-11 items-center rounded-[10px] border border-sidebar-border px-3 text-[13px] font-semibold text-sidebar-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-white/70"
        >
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
