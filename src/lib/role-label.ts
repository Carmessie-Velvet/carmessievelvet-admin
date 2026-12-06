import { USER_ROLE_LABEL, type UserRole } from "@/types/users";

/** Orden de "el rol más alto primero", para mostrar uno solo cuando una cuenta tiene varios. */
const ROLE_PRIORITY: UserRole[] = ["SUPER_ADMIN", "ADMIN", "SALES", "MARKETING", "SUPPORT", "USER"];

/** El nombre del rol que se muestra en el menú y en la pantalla "Más" (ej. "Ventas", "Atención al cliente"). */
export function roleLabelFor(roles: readonly string[]): string {
  const top = ROLE_PRIORITY.find((role) => roles.includes(role));
  return top ? USER_ROLE_LABEL[top] : "Equipo";
}
