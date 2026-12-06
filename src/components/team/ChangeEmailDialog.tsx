"use client";

import { useState } from "react";
import { toast } from "sonner";
import { userService } from "@/services/user-service";
import { ApiError } from "@/lib/api-client";
import { FIELD } from "@/components/promos/form-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { ApiUser } from "@/types/users";

/** Cambiar el correo de una cuenta (solo Super admin): cierra todas sus sesiones y se le pide verificar el correo nuevo. */
export function ChangeEmailDialog({
  target,
  onClose,
  onSaved,
}: {
  target: ApiUser | null;
  onClose: () => void;
  onSaved: (user: ApiUser) => void;
}) {
  const [email, setEmail] = useState(target?.email ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!target) return;
    setSaving(true);
    try {
      const updated = await userService.changeUserEmail(target.id, email.trim());
      toast.success("Correo actualizado.");
      onSaved(updated);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo cambiar el correo.");
    } finally {
      setSaving(false);
    }
  }

  const name = target ? `${target.firstName} ${target.lastName}` : "";

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cambiar correo de {name}</DialogTitle>
          <DialogDescription>Cierra todas sus sesiones y se le pide verificar el correo nuevo.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-email" className="text-sm leading-none font-medium">
              Correo nuevo
            </label>
            <Input id="new-email" className={FIELD} type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-9 md:h-8" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" className="h-9 md:h-8" disabled={saving || !email.trim() || email.trim() === target?.email}>
              {saving ? "Guardando…" : "Cambiar correo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
