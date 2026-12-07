"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, CircleHelp, Loader2, Search, UserPlus } from "lucide-react";
import { userService } from "@/services/user-service";
import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/api-client";
import { SettingsHeader } from "@/components/settings/SettingsHeader";
import { Pills } from "@/components/promos/Pills";
import { TeamMemberRow } from "@/components/team/TeamMemberRow";
import { RoleDialog, type RoleDialogMode } from "@/components/team/RoleDialog";
import { CreateAccountDialog } from "@/components/team/CreateAccountDialog";
import { ChangeEmailDialog } from "@/components/team/ChangeEmailDialog";
import { CustomerOrdersDialog } from "@/components/team/CustomerOrdersDialog";
import { RolesMatrixDialog } from "@/components/team/RolesMatrixDialog";
import { staffAccountErrorMessage } from "@/components/team/team-errors";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { GRANTABLE_ROLES, USER_ROLE_LABEL, type ApiUser, type UserRole } from "@/types/users";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

type RoleFilter = UserRole | "ALL";

const FILTER_OPTIONS: { value: RoleFilter; label: string }[] = [
  { value: "ALL", label: "Todas" },
  { value: "ADMIN", label: USER_ROLE_LABEL.ADMIN },
  { value: "SALES", label: USER_ROLE_LABEL.SALES },
  { value: "SUPPORT", label: USER_ROLE_LABEL.SUPPORT },
  { value: "MARKETING", label: USER_ROLE_LABEL.MARKETING },
  { value: "SUPER_ADMIN", label: USER_ROLE_LABEL.SUPER_ADMIN },
  { value: "USER", label: USER_ROLE_LABEL.USER },
];

// Lo que ofrece «Cambiar rol»: los roles de staff, o «Cliente», que le quita
// todos los de staff y deja la cuenta como una cuenta normal de la tienda
// (`PATCH /users/:id/role` con `role: "USER"`).
const ROLE_CHANGE_OPTIONS: UserRole[] = [...GRANTABLE_ROLES, "USER"];

type RoleDialogState = { target: ApiUser; mode: RoleDialogMode; initialRole: UserRole };

/**
 * Ajustes · Equipo y roles (rediseño 2026-12): quién tiene cuenta, qué rol
 * tiene cada persona y qué puede hacer con él. Las acciones de cada cuenta
 * (cambiar rol, dar otro, cambiar correo, eliminar) están en el menú «⋯» de su
 * fila; «Quién ve qué» explica qué entra cada rol.
 */
export default function UsersPage() {
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { confirm } = useConfirmDialog();

  const [users, setUsers] = useState<ApiUser[] | null>(null);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [page, setPage] = useState(1);

  const [busyId, setBusyId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [emailTarget, setEmailTarget] = useState<ApiUser | null>(null);
  const [ordersTarget, setOrdersTarget] = useState<ApiUser | null>(null);
  const [roleDialog, setRoleDialog] = useState<RoleDialogState | null>(null);

  // Buscar en la API en cada tecla sería un llamado por letra — se espera una
  // pausa de tecleo antes de pedir la lista. `setLoading(true)` vive dentro del
  // callback del `setTimeout` (no síncrono en el cuerpo del efecto).
  //
  // ⚠️ Bug real encontrado en vivo, en dos vueltas: todo efecto corre también al
  // montar, así que sin comparar contra algo ese primer disparo hacía
  // `setLoading(true)` y luego `setSearch("")`/`setPage(1)` con los mismos valores
  // con los que ya arrancaban — React nunca detectaba un cambio, el efecto de
  // carga (el único que pone `loading` en `false`) no volvía a correr y la lista
  // quedaba atenuada para siempre. Un `useRef` como bandera de «ya montó» no
  // alcanza: Strict Mode repite cada efecto al montar SIN reiniciar los refs. La
  // comparación `trimmed === search` no depende de nada mutable entre corridas.
  useEffect(() => {
    const id = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed === search) return;
      setLoading(true);
      setSearch(trimmed);
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [searchInput, search]);

  useEffect(() => {
    let cancelled = false;

    userService
      .getUsers({
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
        role: roleFilter === "ALL" ? undefined : roleFilter,
      })
      .then((result) => {
        if (cancelled) return;
        setUsers(result.items);
        setTotal(result.total);
        setTotalPages(result.totalPages);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError("No se pudieron cargar los usuarios.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, search, roleFilter, router]);

  const isSuperAdmin = currentUser?.roles.includes("SUPER_ADMIN") ?? false;

  function replaceUser(updated: ApiUser) {
    setUsers((prev) => prev?.map((u) => (u.id === updated.id ? updated : u)) ?? prev);
  }

  function changeRoleFilter(next: RoleFilter) {
    // Pulsar el filtro que ya está activo no cambia nada: sin este guard `loading` se quedaría encendido (el efecto de carga no vuelve a correr).
    if (next === roleFilter) return;
    setLoading(true);
    setRoleFilter(next);
    setPage(1);
  }

  /** Una cuenta nueva se ve al volver a la primera página sin filtros. */
  async function handleCreated() {
    setCreateOpen(false);
    // Si los filtros ya estaban así, cambiar el state no dispara el efecto de carga (mismo valor): por eso se vuelve a pedir la lista aquí mismo.
    setSearchInput("");
    setSearch("");
    setRoleFilter("ALL");
    setPage(1);
    setLoading(true);
    try {
      const result = await userService.getUsers({ page: 1, limit: PAGE_SIZE });
      setUsers(result.items);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch {
      toast.error("La cuenta se creó, pero no se pudo recargar la lista.");
    } finally {
      setLoading(false);
    }
  }

  function openChangeRole(target: ApiUser) {
    setRoleDialog({
      target,
      mode: { kind: "change", options: ROLE_CHANGE_OPTIONS },
      initialRole: GRANTABLE_ROLES.find((r) => target.roles.includes(r)) ?? "SALES",
    });
  }

  function openAddRole(target: ApiUser, options: UserRole[]) {
    setRoleDialog({ target, mode: { kind: "add", options }, initialRole: options[0] });
  }

  // Mismo endpoint que «Dar un rol» (`/roles/assign` reemplaza el arreglo completo): aquí se manda la lista actual SIN el rol elegido. La API rechaza un arreglo vacío, y tampoco se ofrece la × sobre el último rol.
  async function handleRemoveRole(target: ApiUser, role: UserRole) {
    const ok = await confirm({
      title: `¿Quitar el rol ${USER_ROLE_LABEL[role]} a ${target.firstName} ${target.lastName}?`,
      description: `${target.email} deja de poder usar lo que ese rol le daba en este panel.`,
      confirmLabel: "Quitar",
      destructive: true,
    });
    if (!ok) return;

    setBusyId(target.id);
    try {
      const nextRoles = await userService.assignRoles(
        target.id,
        target.roles.filter((r) => r !== role)
      );
      replaceUser({ ...target, roles: nextRoles });
      toast.success(`Se le quitó el rol ${USER_ROLE_LABEL[role]} a ${target.email}.`);
    } catch (err) {
      toast.error(staffAccountErrorMessage(err, "No se pudo quitar el rol."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteAccount(target: ApiUser) {
    const ok = await confirm({
      title: `¿Eliminar la cuenta de ${target.firstName} ${target.lastName}?`,
      description:
        `${target.email} deja de poder entrar a este panel y desaparece de la lista. ` +
        `El correo queda libre para crear otra cuenta. Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar cuenta",
      destructive: true,
    });
    if (!ok) return;

    setBusyId(target.id);
    try {
      await userService.deleteStaffAccount(target.id);
      setUsers((prev) => prev?.filter((u) => u.id !== target.id) ?? prev);
      setTotal((t) => Math.max(0, t - 1));
      toast.success(`Se eliminó la cuenta de ${target.email}.`);
    } catch (err) {
      toast.error(staffAccountErrorMessage(err, "No se pudo eliminar la cuenta."));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 md:gap-4">
      <SettingsHeader
        subtitle={
          users
            ? `${total} ${total === 1 ? "cuenta" : "cuentas"}${roleFilter !== "ALL" || search ? " con ese filtro." : ". Cada persona entra directo a lo suyo según su rol."}`
            : error
              ? "No se pudieron cargar los usuarios."
              : "Quién entra al panel y qué puede hacer cada persona."
        }
        actions={
          <>
            <Button type="button" variant="outline" className="h-9 gap-1.5 px-3 text-[13px] md:h-8" onClick={() => setMatrixOpen(true)}>
              <CircleHelp className="size-4" aria-hidden="true" />
              Quién ve qué
            </Button>
            <Button type="button" className="h-9 gap-1.5 px-3 text-[13px] md:h-8" onClick={() => setCreateOpen(true)}>
              <UserPlus className="size-4" aria-hidden="true" />
              Crear cuenta
            </Button>
          </>
        }
      />

      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between md:gap-3">
        <div className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por correo"
            aria-label="Buscar por correo"
            className="h-10 pl-9 md:h-9"
          />
        </div>
        <Pills
          value={roleFilter}
          options={FILTER_OPTIONS}
          onChange={changeRoleFilter}
          label="Filtrar por rol"
          className="-mx-4 flex-nowrap overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
        />
      </div>

      {!users && !error && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {users && users.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line py-12 text-center text-sm text-muted-foreground">Ningún usuario coincide con el filtro.</div>
      )}

      {users && users.length > 0 && (
        <>
          <Card className={cn("overflow-hidden py-0 transition-opacity", loading && "opacity-60")}>
            <ul className="divide-y divide-line">
              {users.map((u) => (
                <TeamMemberRow
                  key={u.id}
                  user={u}
                  isSelf={u.id === currentUser?.id}
                  viewerIsSuperAdmin={isSuperAdmin}
                  busy={busyId === u.id}
                  onChangeRole={openChangeRole}
                  onAddRole={openAddRole}
                  onRemoveRole={(target, role) => void handleRemoveRole(target, role)}
                  onChangeEmail={setEmailTarget}
                  onDelete={(target) => void handleDeleteAccount(target)}
                  onViewOrders={setOrdersTarget}
                />
              ))}
            </ul>
          </Card>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] text-muted-foreground">
                Página {page} de {totalPages} · {total} en total
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1 px-3 text-[13px] md:h-8"
                  disabled={page <= 1 || loading}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p - 1);
                  }}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1 px-3 text-[13px] md:h-8"
                  disabled={page >= totalPages || loading}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p + 1);
                  }}
                >
                  Siguiente
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <CreateAccountDialog open={createOpen} onOpenChange={setCreateOpen} isSuperAdmin={isSuperAdmin} onCreated={() => void handleCreated()} />
      <RolesMatrixDialog open={matrixOpen} onOpenChange={setMatrixOpen} />

      {roleDialog && (
        <RoleDialog
          key={`${roleDialog.target.id}-${roleDialog.mode.kind}`}
          target={roleDialog.target}
          mode={roleDialog.mode}
          initialRole={roleDialog.initialRole}
          onClose={() => setRoleDialog(null)}
          onSaved={(updated, message) => {
            replaceUser(updated);
            toast.success(message);
            setRoleDialog(null);
          }}
        />
      )}

      {ordersTarget && <CustomerOrdersDialog key={ordersTarget.id} target={ordersTarget} onClose={() => setOrdersTarget(null)} />}

      {emailTarget && (
        <ChangeEmailDialog
          key={emailTarget.id}
          target={emailTarget}
          onClose={() => setEmailTarget(null)}
          onSaved={(updated) => {
            replaceUser(updated);
            setEmailTarget(null);
          }}
        />
      )}
    </div>
  );
}
