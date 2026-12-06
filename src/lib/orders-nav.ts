/**
 * La lista de órdenes que se tenía a la vista (con su filtro) cuando se abrió
 * una — así, dentro de la orden, las flechas «anterior / siguiente» recorren
 * esa misma lista y no todas las órdenes. Vive en `sessionStorage` (por
 * pestaña): si se abre una orden desde un enlace directo no hay lista
 * guardada y la pantalla cae a la vista «Activas».
 */
const KEY = "carmessie-orders-nav";

export interface OrdersNavItem {
  id: string;
  /** El folio que se ve en pantalla (CM-001231), para rotular las flechas. */
  folio: string;
}

export interface OrdersNavList {
  /** Las órdenes, en el orden en que se veían en la lista. */
  items: OrdersNavItem[];
  /** Cómo se llamaba la vista ("Activas", "Atrasadas", …), para el enlace de regreso. */
  label: string;
}

export function saveOrdersNav(list: OrdersNavList): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Sin sessionStorage (modo privado estricto): las flechas usan la vista por defecto.
  }
}

export function readOrdersNav(): OrdersNavList | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OrdersNavList>;
    if (!Array.isArray(parsed.items)) return null;
    const items = parsed.items.filter(
      (i): i is OrdersNavItem => typeof i?.id === "string" && typeof i?.folio === "string"
    );
    return { items, label: parsed.label ?? "Órdenes" };
  } catch {
    return null;
  }
}
