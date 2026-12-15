import {
  Bell,
  Home,
  MessageCircle,
  Package,
  Scissors,
  Settings,
  ShoppingBag,
  Tag,
  Undo2,
  Image as ImageIcon,
  type LucideIcon,
} from "lucide-react";

/**
 * Menú del panel (rediseño 2026-12): tres grupos — Operación, Tienda y
 * Negocio — con una sola entrada por tema. `also` lista las rutas que viven
 * dentro de esa entrada (por ejemplo «Productos» agrupa las categorías)
 * para resaltarla mientras se está en cualquiera de ellas.
 * Quién ve qué lo decide `lib/nav-access.ts`.
 */
export interface PanelNavItem {
  /** Clave estable (para el badge y para pruebas manuales). */
  key: "hoy" | "avisos" | "ordenes" | "conversaciones" | "devoluciones" | "produccion" | "productos" | "promociones" | "escaparate" | "ajustes";
  href: string;
  label: string;
  /** Texto corto para la barra de abajo en teléfono. */
  short: string;
  icon: LucideIcon;
  also?: string[];
}

export interface PanelNavGroup {
  label: string;
  items: PanelNavItem[];
}

export const PANEL_NAV: PanelNavGroup[] = [
  {
    label: "Operación",
    items: [
      { key: "hoy", href: "/", label: "Hoy", short: "Hoy", icon: Home },
      { key: "avisos", href: "/avisos", label: "Avisos", short: "Avisos", icon: Bell },
      { key: "ordenes", href: "/ordenes", label: "Órdenes", short: "Órdenes", icon: Package },
      { key: "conversaciones", href: "/conversaciones", label: "Conversaciones", short: "Mensajes", icon: MessageCircle },
      { key: "devoluciones", href: "/devoluciones", label: "Devoluciones", short: "Devol.", icon: Undo2 },
      { key: "produccion", href: "/produccion", label: "Producción", short: "Producción", icon: Scissors },
    ],
  },
  {
    label: "Tienda",
    items: [
      { key: "productos", href: "/productos", label: "Productos", short: "Productos", icon: ShoppingBag, also: ["/categorias"] },
      { key: "promociones", href: "/promociones", label: "Promociones", short: "Promos", icon: Tag },
      { key: "escaparate", href: "/inicio", label: "Portada y reseñas", short: "Portada", icon: ImageIcon },
    ],
  },
  {
    label: "Negocio",
    items: [
      {
        key: "ajustes",
        href: "/configuracion",
        label: "Ajustes",
        short: "Ajustes",
        icon: Settings,
        also: ["/envios-automatizados", "/guia-de-tallas", "/usuarios"],
      },
    ],
  },
];

export function isNavItemActive(item: PanelNavItem, pathname: string): boolean {
  if (item.href === "/") return pathname === "/";
  return [item.href, ...(item.also ?? [])].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Las que van en la barra de abajo del teléfono, en orden (después va «Más»).
 * Mensajes está a la mano porque una clienta esperando respuesta no puede
 * quedar escondida detrás de «Más»; Devoluciones pasó a «Más» (con su aviso
 * rojo) y la campana de arriba junta todo lo pendiente.
 */
export const MOBILE_TAB_KEYS: PanelNavItem["key"][] = ["hoy", "ordenes", "conversaciones", "produccion"];
