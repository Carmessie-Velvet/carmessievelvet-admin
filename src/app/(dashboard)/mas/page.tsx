"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { useAuth } from "@/context/auth-context";
import { usePanelCounts } from "@/context/panel-counts-context";
import { isNavItemVisible } from "@/lib/nav-access";
import { roleLabelFor } from "@/lib/role-label";

const MORE_LINKS = [
  { href: "/devoluciones", label: "Devoluciones", hint: "Solicitudes de las clientas por responder" },
  { href: "/productos", label: "Productos", hint: "Catálogo y categorías" },
  { href: "/promociones", label: "Promociones", hint: "Cupones y descuentos" },
  { href: "/inicio", label: "Portada y reseñas", hint: "Portada, banner y reseñas" },
  { href: "/configuracion", label: "Tienda y horario", hint: "Nombre, logo y días de pedidos" },
  { href: "/envios-automatizados", label: "Envíos y guías", hint: "Saldo, origen y paquetes" },
  { href: "/guia-de-tallas", label: "Guía de tallas", hint: "Medidas que da el asistente de WhatsApp" },
  { href: "/usuarios", label: "Equipo y roles", hint: "Quién tiene acceso y con qué rol" },
];

/**
 * «Más» (pensada para el teléfono, donde la barra de abajo solo tiene cuatro
 * pantallas): el resto de las pantallas del panel y la cuenta — Devoluciones
 * incluida, con su número rojo. Cada rol ve solo lo que puede abrir; Atención al
 * cliente solo ve su cuenta.
 */
export default function MorePage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const roles = user?.roles ?? [];
  const links = MORE_LINKS.filter((link) => isNavItemVisible(link.href, roles));
  const { pendingReturns } = usePanelCounts();

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHeader title="Más" />

      {links.length > 0 ? (
        <ul className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
          {links.map((link) => (
            <li key={link.href} className="border-b border-border last:border-b-0">
              <Link
                href={link.href}
                className="flex min-h-14 items-center gap-3 px-4 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
              >
                <span className="flex-1">
                  <span className="block font-bold">{link.label}</span>
                  <span className="block text-[13px] text-muted-foreground">{link.hint}</span>
                </span>
                {link.href === "/devoluciones" && pendingReturns > 0 && (
                  <span
                    aria-label={`${pendingReturns} por responder`}
                    className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#c4332a] px-1 text-xs font-bold text-white"
                  >
                    {pendingReturns}
                  </span>
                )}
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Con el rol de {roleLabelFor(roles)}, aquí solo está tu cuenta: tus pantallas están en la barra de abajo.
        </p>
      )}

      <section aria-label="Tu cuenta" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
        <span
          aria-hidden="true"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-sand text-sm font-extrabold text-sidebar"
        >
          CV
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{user?.email ?? "Equipo Carmessie"}</div>
          <div className="text-[13px] text-muted-foreground">{roleLabelFor(roles)}</div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-11 rounded-[10px] border border-line px-4 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
        >
          Cerrar sesión
        </button>
      </section>
    </div>
  );
}
