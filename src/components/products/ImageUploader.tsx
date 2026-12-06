"use client";

import { useObjectUrls } from "@/hooks/use-object-urls";
import { PhotoGrid } from "@/components/products/PhotoGrid";

interface ImageUploaderProps {
  value: File[];
  onChange: (files: File[]) => void;
}

/**
 * Las fotos de un producto que todavía no existe: se guardan como archivos
 * pendientes y se suben juntas cuando se crea (`POST /products/:sku/images`).
 * La primera es la portada y se pueden reordenar antes de crear.
 */
export function ImageUploader({ value, onChange }: ImageUploaderProps) {
  const urls = useObjectUrls(value);

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <PhotoGrid
      photos={value.map((file, index) => ({
        key: `${file.name}-${file.lastModified}-${index}`,
        src: urls[index] ?? "",
      }))}
      onAddFiles={(files) => onChange([...value, ...files])}
      onRemove={(index) => onChange(value.filter((_, i) => i !== index))}
      onMove={move}
    />
  );
}
