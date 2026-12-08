"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api-client";
import { orderService } from "@/services/order-service";

const EXTENSION_BY_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

interface ReceiptViewerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  paymentId: string | null;
  /** Encabezado del visor, p. ej. «Comprobante del anticipo». */
  title: string;
  /** Nombre del archivo al descargar, sin extensión. */
  filename: string;
}

/**
 * Visor del comprobante de un pago por transferencia: lo muestra dentro del
 * panel (imagen o PDF) y deja descargarlo o imprimirlo. El archivo se pide a
 * la API (no a S3 directo) para que todo ocurra en el origen del panel: así
 * el navegador permite descargar e imprimir sin reglas CORS en el bucket. El
 * comprobante no se guarda: al cerrar se libera la URL temporal.
 */
export function ReceiptViewerDialog({
  open,
  onOpenChange,
  orderId,
  paymentId,
  title,
  filename,
}: ReceiptViewerDialogProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<{ url: string; mime: string } | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!open || !paymentId) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading flag for the fetch started right below
    setLoading(true);
    setError(null);
    orderService
      .getReceiptBlob(orderId, paymentId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setFile({ url: objectUrl, mime: blob.type });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : "No se pudo cargar el comprobante.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setFile(null);
    };
  }, [open, orderId, paymentId]);

  const isPdf = file?.mime === "application/pdf";
  const isImage = file?.mime.startsWith("image/") ?? false;
  const extension = (file && EXTENSION_BY_MIME[file.mime]) ?? "bin";

  function download() {
    if (!file) return;
    const link = document.createElement("a");
    link.href = file.url;
    link.download = `${filename}.${extension}`;
    link.click();
  }

  function print() {
    if (!file) return;
    if (isPdf) {
      const frame = frameRef.current?.contentWindow;
      if (frame) {
        frame.focus();
        frame.print();
      } else {
        window.open(file.url, "_blank", "noopener,noreferrer");
      }
      return;
    }
    // Una imagen se imprime desde un documento propio: ajustada a la hoja.
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) {
      frame.remove();
      return;
    }
    doc.open();
    doc.write(
      "<!doctype html><html><head><style>@page{margin:12mm}html,body{margin:0}" +
        "img{display:block;margin:0 auto;max-width:100%;max-height:96vh}</style></head><body></body></html>"
    );
    doc.close();
    doc.title = title;
    const img = doc.createElement("img");
    img.onload = () => {
      win.focus();
      win.print();
      setTimeout(() => frame.remove(), 1000);
    };
    img.onerror = () => frame.remove();
    img.src = file.url;
    doc.body.appendChild(img);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Solo la ve el equipo. No se guarda en este navegador.</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-64 items-center justify-center overflow-auto rounded-xl border border-border bg-muted/30">
          {loading && <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Cargando" />}
          {error && <p className="px-6 py-10 text-center text-sm text-destructive">{error}</p>}
          {file && isImage && (
            // eslint-disable-next-line @next/next/no-img-element -- blob URL temporal, no es un asset del sitio
            <img src={file.url} alt={title} className="max-h-[70vh] w-auto max-w-full object-contain" />
          )}
          {file && isPdf && (
            <iframe ref={frameRef} src={file.url} title={title} className="h-[70vh] w-full border-0" />
          )}
          {file && !isImage && !isPdf && (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">
              Este tipo de archivo no se puede mostrar aquí. Descárgalo para abrirlo.
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={!file} onClick={download}>
            <Download className="size-4" /> Descargar
          </Button>
          <Button type="button" variant="outline" disabled={!file || (!isPdf && !isImage)} onClick={print}>
            <Printer className="size-4" /> Imprimir
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
