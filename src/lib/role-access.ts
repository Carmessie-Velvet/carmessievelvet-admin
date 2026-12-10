import type { UserRole } from "@/types/users";

/**
 * «Quién ve qué» — lo que cada rol del panel ve y puede hacer, para explicarlo
 * en la pantalla de Equipo. Es solo texto de ayuda: lo que de verdad decide el
 * acceso vive en `lib/nav-access.ts` (menú y rutas) y en cada acción (los
 * roles que la API acepta). Si cambia uno, hay que actualizar este también.
 */

type PanelRole = Exclude<UserRole, "USER">;

export interface RoleCard {
  role: PanelRole;
  /** Lo primero que ve al entrar. */
  home: string;
  /** Las entradas de su menú. */
  menu: string[];
  note: string;
}

const FULL_MENU = ["Hoy", "Órdenes", "Conversaciones", "Devoluciones", "Producción", "Productos", "Promociones", "Portada y reseñas", "Ajustes"];

export const ROLE_CARDS: RoleCard[] = [
  { role: "SUPER_ADMIN", home: "Hoy", menu: FULL_MENU, note: "Todo. Además puede cambiar correos y dar o quitar cualquier rol." },
  { role: "ADMIN", home: "Hoy", menu: FULL_MENU, note: "Todo el panel. En equipo tiene algunos límites (abajo)." },
  { role: "SALES", home: "Órdenes", menu: ["Órdenes", "Conversaciones", "Devoluciones", "Producción"], note: "Mueve órdenes, genera guías y resuelve devoluciones." },
  { role: "SUPPORT", home: "Órdenes", menu: ["Órdenes", "Conversaciones"], note: "Contesta los chats de WhatsApp. Consulta, reenvía correos, deja notas y descarga guías. No cambia nada de la orden." },
  { role: "MARKETING", home: "Productos", menu: ["Productos", "Promociones"], note: "Catálogo, cupones y descuentos. No ve órdenes ni ventas." },
];

/** Las columnas de la tabla, en el mismo orden que `ROLE_CARDS`. */
export const MATRIX_ROLES: { role: PanelRole; short: string }[] = [
  { role: "SUPER_ADMIN", short: "Super admin" },
  { role: "ADMIN", short: "Admin" },
  { role: "SALES", short: "Ventas" },
  { role: "SUPPORT", short: "Atención" },
  { role: "MARKETING", short: "Marketing" },
];

export type MatrixCell = true | false | string;

export interface MatrixRow {
  label: string;
  /** Una entrada por rol, en el orden de `MATRIX_ROLES`: `true` = sí, `false` = no, o un texto corto si es parcial. */
  cells: MatrixCell[];
}

export interface MatrixGroup {
  title: string;
  rows: MatrixRow[];
}

const row = (label: string, who: string, partial: Partial<Record<string, string>> = {}): MatrixRow => ({
  label,
  // s = Super admin, a = Admin, v = Ventas, t = Atención, m = Marketing
  cells: ["s", "a", "v", "t", "m"].map((key) => partial[key] ?? who.includes(key)),
});

export const ROLE_MATRIX: MatrixGroup[] = [
  {
    title: "Pantallas",
    rows: [
      row("Hoy (pendientes y ventas)", "sa"),
      row("Cifras del negocio: ventas, ingresos y reembolsos sumados", "sa"),
      row("Órdenes", "savt"),
      row("Conversaciones (chats de WhatsApp)", "savt"),
      row("Devoluciones", "sav"),
      row("Producción", "sav"),
      row("Productos", "sam"),
      row("Categorías", "sa"),
      row("Promociones (cupones y descuentos)", "sam"),
      row("Portada, banner y reseñas", "sa"),
      row("Ajustes: tienda, envíos y equipo", "sa"),
    ],
  },
  {
    title: "Dentro de una orden",
    rows: [
      row("Ver, reenviar correo, notas y descargar guía", "savt"),
      row("Cambiar estado y generar guía", "sav"),
      row("Cambiar talla, cancelar o reembolsar", "sav"),
      row("Corregir número de guía y ver su costo real", "sav"),
      row("Exportar producción", "sav"),
      row("Corregir el correo de una compra como invitada", "s"),
    ],
  },
  {
    title: "Equipo",
    rows: [
      row("Crear cuentas Admin", "sa"),
      row("Crear cuentas de Ventas, Atención o Marketing", "s"),
      row("Cambiar el rol de alguien del equipo", "sa"),
      row("Sumar un segundo rol", "s", { a: "Solo Admin" }),
      row("Quitar un rol suelto", "s"),
      row("Eliminar una cuenta del equipo", "sa"),
      row("Cambiar el correo de una cuenta", "s"),
    ],
  },
];
