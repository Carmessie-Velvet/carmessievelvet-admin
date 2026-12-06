"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useObjectUrls } from "@/hooks/use-object-urls";
import { validateProductVideoFile } from "@/lib/product-video-validation";
import { VideoField } from "@/components/products/VideoField";

interface VideoUploaderProps {
  value: File | null;
  onChange: (file: File | null) => void;
}

/**
 * El video pendiente de «Nuevo producto»: se guarda como archivo y se sube
 * cuando el producto ya existe, igual que las fotos. Antes de aceptarlo pasa
 * por `validateProductVideoFile` — la API solo revisa el formato y el peso,
 * no la duración, la resolución ni el bitrate.
 */
export function VideoUploader({ value, onChange }: VideoUploaderProps) {
  const [validating, setValidating] = useState(false);
  const files = useMemo(() => (value ? [value] : []), [value]);
  const [previewUrl] = useObjectUrls(files);

  async function handleFile(file: File) {
    setValidating(true);
    try {
      const result = await validateProductVideoFile(file);
      if (!result.ok) {
        toast.error(result.reason ?? "Video no válido.");
        return;
      }
      onChange(file);
    } finally {
      setValidating(false);
    }
  }

  return (
    <VideoField src={previewUrl ?? null} busy={validating} onFile={handleFile} onRemove={() => onChange(null)} />
  );
}
