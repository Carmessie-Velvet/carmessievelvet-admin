"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { useProductChecklist } from "@/components/products/ProductPreviewAside";
import { cn } from "@/lib/utils";

/**
 * El marco del formulario de producto: «← Productos», título y, abajo, las
 * secciones en una columna con la vista previa a un lado (solo en pantalla
 * ancha) y la barra de guardar pegada al fondo.
 */
export function ProductFormLayout({
  title,
  subtitle,
  actions,
  aside,
  footer,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** La vista previa y la lista de pendientes. */
  aside: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 md:gap-4">
      <div className="flex flex-col gap-1.5">
        <Link
          href="/productos"
          className="inline-flex w-fit items-center gap-1 text-[13px] font-bold text-primary hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Productos
        </Link>
        <PageHeader title={title} subtitle={subtitle} actions={actions} />
      </div>

      <div className="grid gap-3.5 md:gap-4 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3.5 md:gap-4">
          {children}
          {footer}
        </div>
        <aside className="hidden lg:sticky lg:top-6 lg:block">{aside}</aside>
      </div>
    </div>
  );
}

/**
 * La barra de abajo: qué falta (o que todo está listo) y los botones de
 * cancelar y guardar. Queda pegada al fondo de la pantalla — en teléfono,
 * justo encima de la barra de secciones. Va dentro del `<Form>`: lee el
 * formulario para saber qué datos faltan.
 */
export function ProductFormFooter({
  photoCount,
  isSet,
  readyNote = "Todo listo",
  children,
}: {
  photoCount: number;
  isSet: boolean;
  /** Lo que se dice cuando no falta nada. */
  readyNote?: string;
  children: React.ReactNode;
}) {
  const { missing } = useProductChecklist(photoCount, isSet);

  return (
    <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 px-4 py-2.5 shadow-md backdrop-blur md:bottom-3">
      <p
        className={cn(
          "min-w-0 truncate text-[13px] font-semibold",
          missing.length > 0 ? "text-chip-amber-fg" : "text-muted-foreground"
        )}
      >
        {missing.length > 0 ? (
          <>
            <span className="lg:hidden">
              Falta {missing[0].label.toLowerCase()}
              {missing.length > 1 && ` y ${missing.length - 1} más`}
            </span>
            <span className="hidden lg:inline">
              {missing.length === 1 ? "Falta 1 dato" : `Faltan ${missing.length} datos`}
            </span>
          </>
        ) : (
          readyNote
        )}
      </p>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}
