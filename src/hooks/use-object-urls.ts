import { useEffect, useMemo } from "react";

/**
 * Direcciones temporales para mostrar archivos que todavía no se suben. Se
 * crean cuando cambia la lista de archivos y se liberan al cambiar o al salir.
 */
export function useObjectUrls(files: File[]): string[] {
  const urls = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);

  useEffect(() => {
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [urls]);

  return urls;
}
