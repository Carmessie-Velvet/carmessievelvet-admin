"use client";

import { useState } from "react";
import { toast } from "sonner";
import { catalogService } from "@/services/catalog-service";
import { ApiError } from "@/lib/api-client";
import { validateProductVideoFile } from "@/lib/product-video-validation";
import { VideoField } from "@/components/products/VideoField";

interface ExistingVideoManagerProps {
  sku: string;
  videoUrl: string | null;
  onChange: (videoUrl: string | null) => void;
}

/**
 * El video de un producto que ya existe. Igual que las fotos
 * (`ExistingImagesManager`), cada acción se aplica en el momento: subir uno
 * nuevo reemplaza el anterior (solo hay uno) y el archivo se valida antes de
 * mandarse, con la misma regla que en «Nuevo producto».
 */
export function ExistingVideoManager({ sku, videoUrl, onChange }: ExistingVideoManagerProps) {
  const [busy, setBusy] = useState(false);

  function reportError(error: unknown, fallback: string) {
    toast.error(error instanceof ApiError ? error.message : fallback);
  }

  async function handleFile(file: File) {
    setBusy(true);
    try {
      const result = await validateProductVideoFile(file);
      if (!result.ok) {
        toast.error(result.reason ?? "Video no válido.");
        return;
      }
      onChange(await catalogService.uploadProductVideo(sku, file));
    } catch (error) {
      reportError(error, "No se pudo subir el video.");
    } finally {
      setBusy(false);
    }
  }

  async function removeVideo() {
    setBusy(true);
    try {
      onChange(await catalogService.deleteProductVideo(sku));
    } catch (error) {
      reportError(error, "No se pudo borrar el video.");
    } finally {
      setBusy(false);
    }
  }

  return <VideoField src={videoUrl} busy={busy} onFile={handleFile} onRemove={removeVideo} />;
}
