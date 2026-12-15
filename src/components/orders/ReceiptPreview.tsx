"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { orderService } from "@/services/order-service";

/**
 * El comprobante de un pago a la vista, dentro de la tarjeta, para validarlo sin
 * abrir nada: una imagen se ve en miniatura (al tocarla se abre el visor completo,
 * que además deja descargar e imprimir); un PDF no se puede previsualizar aquí y
 * ofrece abrir el visor. Se pide a la API como el visor (mismo origen del panel) y
 * no se guarda: al desmontarse se libera la URL temporal.
 */
export function ReceiptPreview({
  orderId,
  paymentId,
  mime,
  onOpen,
}: {
  orderId: string;
  paymentId: string;
  mime: string;
  onOpen: () => void;
}) {
  const isImage = mime.startsWith("image/");
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isImage) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    orderService
      .getReceiptBlob(orderId, paymentId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "No se pudo cargar el comprobante.");
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [orderId, paymentId, isImage]);

  if (!isImage) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="flex h-11 items-center gap-2 self-start rounded-xl border border-white/40 px-3.5 text-sm font-bold hover:bg-white/10"
      >
        <FileText className="size-4" aria-hidden="true" /> Abrir el comprobante (PDF)
      </button>
    );
  }
  if (error) return <p className="text-sm opacity-90">{error}</p>;
  if (!url) {
    return (
      <p className="flex items-center gap-2 text-sm opacity-90">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Cargando el comprobante…
      </p>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Ver el comprobante en grande"
      className="self-start overflow-hidden rounded-xl border border-white/40 bg-white focus-visible:ring-2 focus-visible:ring-white"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- blob: URL temporal; next/image no aplica */}
      <img src={url} alt="Comprobante de la transferencia" className="max-h-72 w-auto max-w-full object-contain" />
    </button>
  );
}
