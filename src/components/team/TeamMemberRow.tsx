"use client";

import { Mail, MoreHorizontal, ShieldPlus, ShoppingBag, Trash2, UserCog } from "lucide-react";
import { StatusChip } from "@/components/ui/status-chip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { RoleChip } from "@/components/team/RoleChip";
import { GRANTABLE_ROLES, type ApiUser, type UserRole } from "@/types/users";

/** Tiene al menos un rol de staff (Admin/Marketing/Ventas/Atención al cliente). */
export function isStaff(user: ApiUser): boolean {
  return user.roles.some((r) => GRANTABLE_ROLES.includes(r));
}

/**
 * Cuenta solo de staff: rol de back-office y **sin** `USER`. Solo esas se
 * pueden borrar — una cuenta que además es de cliente (un cliente promovido)
 * tiene pedidos y favoritos propios y a esa se le quita el rol, no se borra.
 * La API lo exige igual (409); esto solo evita ofrecer la acción de más.
 */
export function isStaffOnly(user: ApiUser): boolean {
  return isStaff(user) && !user.roles.includes("USER") && !user.roles.includes("SUPER_ADMIN");
}

/** Los roles de panel que `viewer` puede sumarle a esta cuenta: Marketing, Ventas y Atención solo los da un Super admin; Admin lo da cualquier Admin. */
export function assignableRolesFor(user: ApiUser, viewerIsSuperAdmin: boolean): UserRole[] {
  if (user.roles.includes("SUPER_ADMIN")) return [];
  return GRANTABLE_ROLES.filter((r) => !user.roles.includes(r) && (r === "ADMIN" || viewerIsSuperAdmin));
}

/** Las iniciales del nombre y del apellido; una palabra que no empieza con letra, como «(ejemplo)», no cuenta. */
function initials(user: ApiUser): string {
  const letters = [user.firstName, user.lastName].map((part) => part.trim().split(/\s+/).find((word) => /^\p{L}/u.test(word))?.charAt(0) ?? "");
  return letters.join("").toUpperCase() || "?";
}

/**
 * Una persona de la lista: avatar con iniciales, nombre y correo, sus roles
 * (con la × para quitarlos si quien mira es Super admin) y un menú «⋯» con lo
 * que se puede hacer con su cuenta. En teléfono los roles pasan debajo. Tocar el
 * nombre (o «Ver compras» en el menú) abre sus compras.
 */
export function TeamMemberRow({
  user,
  isSelf,
  viewerIsSuperAdmin,
  busy,
  onChangeRole,
  onAddRole,
  onRemoveRole,
  onChangeEmail,
  onDelete,
  onViewOrders,
}: {
  user: ApiUser;
  isSelf: boolean;
  viewerIsSuperAdmin: boolean;
  busy: boolean;
  onChangeRole: (user: ApiUser) => void;
  onAddRole: (user: ApiUser, options: UserRole[]) => void;
  onRemoveRole: (user: ApiUser, role: UserRole) => void;
  onChangeEmail: (user: ApiUser) => void;
  onDelete: (user: ApiUser) => void;
  onViewOrders: (user: ApiUser) => void;
}) {
  const name = `${user.firstName} ${user.lastName}`;
  const isSuperAdminRow = user.roles.includes("SUPER_ADMIN");
  const assignable = assignableRolesFor(user, viewerIsSuperAdmin);
  // Nunca se puede quitar el único rol que le queda a alguien (la API lo rechaza) ni tocar los de un Super admin.
  const canRemoveRole = viewerIsSuperAdmin && !isSuperAdminRow && user.roles.length > 1;

  const canChangeRole = isStaff(user) && !isSuperAdminRow;
  const canAddRole = assignable.length > 0;
  const canChangeEmail = viewerIsSuperAdmin;
  const canDelete = isStaffOnly(user);
  // Ninguna de estas acciones se aplica a la propia cuenta: dejaría a quien la hace sin acceso (o sin sesión).
  const hasMenu = !isSelf && (canChangeRole || canAddRole || canChangeEmail || canDelete);
  // «Ver compras» sí aplica a cualquier cuenta, la propia incluida; por eso el nombre la abre en todas las filas aunque no haya menú.

  return (
    <li className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,15rem)_7.5rem_2rem] md:px-5 md:py-2.5">
      <span
        className="flex size-9 items-center justify-center rounded-full bg-chip-neutral text-xs font-black text-chip-neutral-fg md:size-9"
        aria-hidden="true"
      >
        {initials(user)}
      </span>

      <button
        type="button"
        onClick={() => onViewOrders(user)}
        title="Ver sus compras"
        aria-label={`Ver las compras de ${name}`}
        className="group min-w-0 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <span className="flex items-center gap-1.5 text-sm leading-snug font-black group-hover:underline">
          <span className="truncate">{name}</span>
          {isSelf && (
            <span className="shrink-0 rounded-full border border-line px-1.5 py-px text-[11px] font-bold text-muted-foreground" title="Es tu cuenta: no puedes cambiarte el rol, el correo ni borrarla desde aquí.">
              Tú
            </span>
          )}
        </span>
        <span className="block truncate text-[13px] leading-snug text-muted-foreground">
          {user.email}
          {user.phoneNumber && <span className="max-md:hidden"> · {user.phoneNumber}</span>}
        </span>
      </button>

      <div className="col-span-2 col-start-2 row-start-2 flex min-w-0 flex-wrap items-center gap-1 md:col-span-1 md:col-start-3 md:row-start-1">
        {user.roles.map((role) => (
          <RoleChip key={role} role={role} owner={name} disabled={busy} onRemove={canRemoveRole ? () => onRemoveRole(user, role) : undefined} />
        ))}
        {!user.enabled && (
          <StatusChip tone="red" className="px-2.5 py-0.5 text-xs">
            Deshabilitada
          </StatusChip>
        )}
        {/*
          Etiqueta «Sin verificar» DESACTIVADA (2026-11-18): la API ya no exige ni manda la
          verificación del correo (EMAIL_VERIFICATION_REQUIRED apagada), así que toda cuenta
          nueva tiene `emailVerifiedAt` en null y la etiqueta saldría en todas sin significar
          nada. Si se reactiva la verificación en la API, volver a mostrarla:
          {!user.emailVerifiedAt && <StatusChip tone="neutral">Sin verificar</StatusChip>}
        */}
      </div>

      <p className="text-xs whitespace-nowrap text-muted-foreground max-md:hidden">
        Desde {new Date(user.createdAt).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}
      </p>

      <div className="col-start-3 row-start-1 flex justify-end md:col-start-5">
        {hasMenu && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Acciones de ${name}`}
              title="Acciones"
              disabled={busy}
              className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50 data-popup-open:bg-muted md:size-8"
            >
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-48">
              <DropdownMenuItem className="py-2 md:py-1" onClick={() => onViewOrders(user)}>
                <ShoppingBag aria-hidden="true" />
                Ver compras
              </DropdownMenuItem>
              {canChangeRole && (
                <DropdownMenuItem className="py-2 md:py-1" onClick={() => onChangeRole(user)}>
                  <UserCog aria-hidden="true" />
                  Cambiar rol
                </DropdownMenuItem>
              )}
              {canAddRole && (
                <DropdownMenuItem className="py-2 md:py-1" onClick={() => onAddRole(user, assignable)}>
                  <ShieldPlus aria-hidden="true" />
                  Dar un rol
                </DropdownMenuItem>
              )}
              {canChangeEmail && (
                <DropdownMenuItem className="py-2 md:py-1" onClick={() => onChangeEmail(user)}>
                  <Mail aria-hidden="true" />
                  Cambiar correo
                </DropdownMenuItem>
              )}
              {canDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" className="py-2 md:py-1" onClick={() => onDelete(user)}>
                    <Trash2 aria-hidden="true" />
                    Eliminar cuenta
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}
