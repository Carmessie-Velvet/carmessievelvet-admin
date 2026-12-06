"use client";

import { useState } from "react";
import { toast } from "sonner";
import { catalogService } from "@/services/catalog-service";
import { ApiError } from "@/lib/api-client";
import { PhotoGrid } from "@/components/products/PhotoGrid";

interface ExistingImagesManagerProps {
  sku: string;
  images: string[];
  onChange: (images: string[]) => void;
}

/**
 * Las fotos de un producto que ya existe. A diferencia de `ImageUploader`
 * (que guarda archivos pendientes hasta crear), cada acción — agregar,
 * borrar, mover — llama a la API en el momento: son endpoints propios de un
 * producto ya creado y no hay nada «pendiente» que guardar después.
 */
export function ExistingImagesManager({ sku, images, onChange }: ExistingImagesManagerProps) {
  const [busy, setBusy] = useState<"upload" | "reorder" | string | null>(null);

  function reportError(error: unknown, fallback: string) {
    toast.error(error instanceof ApiError ? error.message : fallback);
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;

    const next = [...images];
    [next[index], next[target]] = [next[target], next[index]];

    setBusy("reorder");
    try {
      onChange(await catalogService.reorderProductImages(sku, next));
    } catch (error) {
      reportError(error, "No se pudo reordenar las fotos.");
    } finally {
      setBusy(null);
    }
  }

  async function removeAt(index: number) {
    const url = images[index];
    setBusy(url);
    try {
      onChange(await catalogService.deleteProductImage(sku, url));
    } catch (error) {
      reportError(error, "No se pudo borrar la foto.");
    } finally {
      setBusy(null);
    }
  }

  async function addFiles(files: File[]) {
    setBusy("upload");
    try {
      onChange(await catalogService.uploadProductImages(sku, files));
    } catch (error) {
      reportError(error, "No se pudieron subir las fotos.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <PhotoGrid
      photos={images.map((url) => ({ key: url, src: url }))}
      busyKey={busy !== "upload" && busy !== "reorder" ? busy : null}
      adding={busy === "upload"}
      disabled={busy !== null}
      onAddFiles={addFiles}
      onRemove={removeAt}
      onMove={move}
    />
  );
}
