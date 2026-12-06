"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImageIcon, Loader2 } from "lucide-react";
import { settingsService } from "@/services/settings-service";
import { ApiError } from "@/lib/api-client";
import { Panel } from "@/components/today/panels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FIELD } from "@/components/promos/form-bits";
import type { ApiAppSettings } from "@/types/settings";

// Mismos límites que valida la API en `POST /v1/settings/logo` — aquí solo para
// rechazar un archivo obviamente inválido antes de subirlo; la API vuelve a validar.
const ALLOWED_LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;

/**
 * «Nombre y logo»: lo que aparece en los correos que recibe la compradora
 * (confirmaciones de pedido, avisos de envío…). El nombre se guarda con su
 * botón; el logo se sube en cuanto se elige el archivo.
 */
export function StoreIdentityPanel({
  settings,
  onChange,
}: {
  settings: ApiAppSettings;
  onChange: (settings: ApiAppSettings) => void;
}) {
  const [displayName, setDisplayName] = useState(settings.displayName);
  const [savingName, setSavingName] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const isNameDirty = displayName.trim() !== settings.displayName;

  async function handleSaveName() {
    const trimmed = displayName.trim();
    if (!trimmed) {
      toast.error("El nombre no puede estar vacío.");
      return;
    }
    setSavingName(true);
    try {
      const updated = await settingsService.updateAppSettings({ displayName: trimmed });
      onChange(updated);
      setDisplayName(updated.displayName);
      toast.success("Nombre actualizado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar el nombre.");
    } finally {
      setSavingName(false);
    }
  }

  async function handleLogoFile(file: File | null) {
    if (!file) return;
    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      toast.error("El logo debe ser JPEG, PNG o WEBP.");
      return;
    }
    if (file.size > MAX_LOGO_SIZE_BYTES) {
      toast.error("El logo no puede pesar más de 5 MB.");
      return;
    }
    setUploadingLogo(true);
    try {
      onChange(await settingsService.uploadLogo(file));
      toast.success("Logo actualizado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo subir el logo.");
    } finally {
      setUploadingLogo(false);
    }
  }

  return (
    <Panel title="Nombre y logo" subtitle="Se usan en los correos que reciben las compradoras.">
      <form
        className="flex flex-col gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (isNameDirty && !savingName) void handleSaveName();
        }}
      >
        <label htmlFor="displayName" className="text-sm leading-none font-medium">
          Nombre de la tienda
        </label>
        <div className="flex gap-2">
          <Input
            id="displayName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={120}
            className={FIELD}
          />
          <Button type="submit" className="h-10 shrink-0 md:h-9" disabled={!isNameDirty || savingName}>
            {savingName ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </form>

      <div className="flex items-center gap-3">
        <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-muted">
          {settings.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.logoUrl} alt="Logo de la tienda" className="h-full w-full object-contain" />
          ) : (
            <ImageIcon className="size-5 text-muted-foreground" aria-hidden="true" />
          )}
        </span>
        <div className="flex min-w-0 flex-col items-start gap-1">
          <Button type="button" variant="outline" className="h-9 gap-1.5 px-3 text-[13px] md:h-8" disabled={uploadingLogo} onClick={() => logoInputRef.current?.click()}>
            {uploadingLogo && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            {uploadingLogo ? "Subiendo…" : "Cambiar logo"}
          </Button>
          <p className="text-xs text-muted-foreground">JPG, PNG o WEBP de hasta 5 MB.</p>
        </div>
        <input
          ref={logoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            void handleLogoFile(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
      </div>
    </Panel>
  );
}
