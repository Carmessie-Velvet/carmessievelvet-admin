"use client";

import { useState } from "react";
import { toast } from "sonner";
import { userService } from "@/services/user-service";
import { ApiError } from "@/lib/api-client";
import { Pills } from "@/components/promos/Pills";
import { FIELD, Hint, ITEM } from "@/components/promos/form-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GRANTABLE_ROLES, ROLE_HELP, USER_ROLE_LABEL, type CreateAdminPayload, type UserRole } from "@/types/users";

const EMPTY_FORM: CreateAdminPayload = { email: "", password: "", firstName: "", lastName: "", phoneNumber: "" };

/**
 * Crear la cuenta de alguien del equipo. `POST /users/admins` siempre la crea
 * como Admin; si un Super admin eligió otro rol, se corrige de inmediato con
 * `assignRoles` (solo Super admin puede) — por eso un Admin solo ve «Se crea
 * como Admin». Es una orquestación de dos llamadas que ya existen.
 */
export function CreateAccountDialog({
  open,
  onOpenChange,
  isSuperAdmin,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSuperAdmin: boolean;
  onCreated: (role: UserRole) => void;
}) {
  const [form, setForm] = useState<CreateAdminPayload>(EMPTY_FORM);
  const [role, setRole] = useState<UserRole>("ADMIN");
  const [creating, setCreating] = useState(false);

  function setField<K extends keyof CreateAdminPayload>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit() {
    setCreating(true);
    try {
      const created = await userService.createAdmin(form);
      if (role !== "ADMIN") await userService.assignRoles(created.id, [role]);
      toast.success(`Cuenta ${USER_ROLE_LABEL[role]} creada.`);
      setForm(EMPTY_FORM);
      setRole("ADMIN");
      onCreated(role);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo crear la cuenta.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Crear cuenta</DialogTitle>
          <DialogDescription>Podrá entrar al panel con estos datos.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit();
          }}
        >
          {isSuperAdmin ? (
            <div className={`${ITEM} flex flex-col`}>
              <span className="text-sm leading-none font-medium">Rol</span>
              <Pills value={role} options={GRANTABLE_ROLES.map((r) => ({ value: r, label: USER_ROLE_LABEL[r] }))} onChange={setRole} label="Rol de la cuenta" />
              <p className="text-xs leading-snug text-muted-foreground">{ROLE_HELP[role]}</p>
            </div>
          ) : (
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-[13px] text-muted-foreground">
              Se crea como <b className="text-foreground">Admin</b>. Solo un Super admin puede elegir otro rol al crear; después puedes usar «Cambiar rol».
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className={`${ITEM} flex flex-col`}>
              <label htmlFor="acct-first" className="text-sm leading-none font-medium">
                Nombre
              </label>
              <Input id="acct-first" className={FIELD} required value={form.firstName} onChange={(e) => setField("firstName", e.target.value)} autoComplete="off" />
            </div>
            <div className={`${ITEM} flex flex-col`}>
              <label htmlFor="acct-last" className="text-sm leading-none font-medium">
                Apellido
              </label>
              <Input id="acct-last" className={FIELD} required value={form.lastName} onChange={(e) => setField("lastName", e.target.value)} autoComplete="off" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={`${ITEM} flex flex-col`}>
              <label htmlFor="acct-email" className="text-sm leading-none font-medium">
                Correo
              </label>
              <Input id="acct-email" className={FIELD} type="email" required value={form.email} onChange={(e) => setField("email", e.target.value)} autoComplete="off" />
            </div>
            <div className={`${ITEM} flex flex-col`}>
              <label htmlFor="acct-phone" className="text-sm leading-none font-medium">
                Teléfono
              </label>
              <Input id="acct-phone" className={FIELD} required value={form.phoneNumber} onChange={(e) => setField("phoneNumber", e.target.value)} autoComplete="off" />
            </div>
          </div>
          <div className={`${ITEM} flex flex-col`}>
            <label htmlFor="acct-password" className="text-sm leading-none font-medium">
              Contraseña
            </label>
            <Input id="acct-password" className={FIELD} type="password" required minLength={8} value={form.password} onChange={(e) => setField("password", e.target.value)} autoComplete="new-password" />
            <Hint className="text-xs">Mínimo 8 caracteres, con una mayúscula y un número.</Hint>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-9 md:h-8" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" className="h-9 md:h-8" disabled={creating}>
              {creating ? "Creando…" : "Crear cuenta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
