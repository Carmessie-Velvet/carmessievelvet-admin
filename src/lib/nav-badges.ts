import { ordersAttention, totalAttention, type PanelCounts } from "@/context/panel-counts-context";
import type { PanelNavItem } from "@/lib/panel-nav";

/**
 * El número rojo de cada entrada del menú y de la barra de abajo, con cómo se
 * lee en voz alta (`label`). Un solo lugar para que el menú lateral, la barra
 * del teléfono y la campana nunca cuenten distinto.
 */
export function navBadge(
  key: PanelNavItem["key"],
  counts: PanelCounts
): { count: number; label: string } {
  switch (key) {
    case "avisos":
      return { count: totalAttention(counts), label: "avisos" };
    case "ordenes":
      return { count: ordersAttention(counts), label: "por atender" };
    case "conversaciones":
      return { count: counts.pendingChats, label: "por responder" };
    case "devoluciones":
      return { count: counts.pendingReturns, label: "por responder" };
    default:
      return { count: 0, label: "" };
  }
}
