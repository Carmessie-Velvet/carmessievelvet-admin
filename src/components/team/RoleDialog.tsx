"use client";

import { useState } from "react";
import { toast } from "sonner";
import { userService } from "@/services/user-service";
import { Pills } from "@/components/promos/Pills";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROLE_HELP, USER_ROLE_LABEL, type ApiUser, type UserRole } from "@/types/users";
import { staffAccountErrorMessage } from "@/components/team/team-errors";

export type RoleDialogMode = { kind: "change"; options: UserRole[] } | { kind: "add"; options: UserRole[] };

/**
 * Elegir el rol de alguien del equipo. «Cambiar rol» reemplaza el que tiene y
 * surte efecto de inmediato (cualquier Admin puede); «Dar un rol» suma otro sin
 * quitarle los que ya tiene (solo Super admin; un Admin solo puede sumar Admin).
 * «Cliente» le quita todos los roles del panel.
 */
export function RoleDialog({
  target,
  mode,
  initialRole,
  onClose,
  onSaved,
}: {
  target: ApiUser | null;
  mode: RoleDialogMode;
  initialRole: UserRole;
  onClose: () => void;
  onSaved: (user: ApiUser, message: string) => void;
}) {
  const [role, setRole] = useState<UserRole>(initialRole);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!target) return;
    setSaving(true);
    try {
      if (mode.kind === "change") {
        const updated = await userService.changeStaffRole(target.id, role);
        onSaved(updated, role === "USER" ? `${target.email} ya no tiene acceso al panel: quedó como cliente.` : `${target.email} ahora es ${USER_ROLE_LABEL[role]}.`);
      } else {
        // «Admin» usa el endpoint dedicado (cualquier ADMIN puede); Marketing, Ventas y
        // Atención van por `assignRoles`, que reemplaza el arreglo completo — por eso se
        // manda la lista actual más el nuevo, sin duplicados.
        const nextRoles = role === "ADMIN" ? (await userService.promoteToAdmin(target.id)).roles : await userService.assignRoles(target.id, [...new Set([...target.roles, role])]);
        onSaved({ ...target, roles: nextRoles }, `${target.email} ahora tiene el rol ${USER_ROLE_LABEL[role]}.`);
      }
    } catch (err) {
      toast.error(staffAccountErrorMessage(err, mode.kind === "change" ? "No se pudo cambiar el rol." : "No se pudo otorgar el rol."));
    } finally {
      setSaving(false);
    }
  }

  const name = target ? `${target.firstName} ${target.lastName}` : "";

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{mode.kind === "change" ? `Cambiar rol de ${name}` : `Dar un rol a ${name}`}</DialogTitle>
          <DialogDescription>
            {mode.kind === "change" ? "Reemplaza el rol que tiene ahora y surte efecto de inmediato." : "Podrá entrar al panel con ese rol, sin perder los que ya tiene."}
          </DialogDescription>
        </DialogHeader>
        <Pills value={role} options={mode.options.map((r) => ({ value: r, label: USER_ROLE_LABEL[r] }))} onChange={setRole} label="Rol" />
        <p className="rounded-lg bg-muted/60 px-3 py-2 text-[13px] leading-snug text-muted-foreground">{ROLE_HELP[role]}</p>
        <DialogFooter>
          <Button type="button" variant="outline" className="h-9 md:h-8" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" className="h-9 md:h-8" disabled={saving} onClick={() => void handleSave()}>
            {saving ? "Guardando…" : mode.kind === "change" ? "Guardar rol" : `Otorgar ${USER_ROLE_LABEL[role]}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
