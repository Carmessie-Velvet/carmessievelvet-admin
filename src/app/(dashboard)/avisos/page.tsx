"use client";

import Link from "next/link";
import { BellOff, ChevronRight, ClipboardCheck, ClockAlert, MessageCircle, PackageCheck, RefreshCw, Undo2, type LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { totalAttention, usePanelCounts } from "@/context/panel-counts-context";
import { canAccessRoute, canOperateOrders } from "@/lib/nav-access";

interface Notice {
  key: string;
  count: number;
  icon: LucideIcon;
  title: string;
  hint: string;
  href: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Avisos (la campana del teléfono y «Avisos» en el menú de escritorio): todo lo
 * que hoy espera a una persona del equipo, en el orden en que no debería esperar
 * — primero la clienta que escribió, luego el dinero por validar, lo que hay que
 * confirmar, lo vencido y las devoluciones. Cada fila lleva directo a la lista ya
 * filtrada. Solo salen las cosas que el rol puede ver y atender, y solo las que
 * tienen algo pendiente; los mismos números van en la barra y en el menú.
 */
export default function AvisosPage() {
  const { user } = useAuth();
  const counts = usePanelCounts();
  const roles = user?.roles ?? [];

  const seesChats = canAccessRoute("/conversaciones", roles);
  const seesReturns = canAccessRoute("/devoluciones", roles);
  const operatesOrders = canAccessRoute("/ordenes", roles) && canOperateOrders(roles);

  const notices: Notice[] = [
    seesChats && {
      key: "chats",
      count: counts.pendingChats,
      icon: MessageCircle,
      title: plural(counts.pendingChats, "mensaje por responder", "mensajes por responder"),
      hint: "Clientas que escribieron por WhatsApp y esperan a una persona. Solo puedes contestarles hasta 24 horas después de su último mensaje.",
      href: "/conversaciones",
    },
    operatesOrders && {
      key: "receipts",
      count: counts.receiptsToReview,
      icon: ClipboardCheck,
      title: plural(counts.receiptsToReview, "comprobante por validar", "comprobantes por validar"),
      hint: "La clienta ya transfirió el anticipo o el saldo: revisa el comprobante y apruébalo o recházalo.",
      href: "/ordenes?vista=layaway&etapa=comprobantes",
    },
    operatesOrders && {
      key: "drafts",
      count: counts.draftOrders,
      icon: PackageCheck,
      title: plural(counts.draftOrders, "apartado por confirmar", "apartados por confirmar"),
      hint: "Los registró el asistente de WhatsApp. La clienta no recibe su enlace hasta que lo confirmes.",
      href: "/ordenes?vista=layaway&etapa=confirmar",
    },
    operatesOrders && {
      key: "overdue",
      count: counts.overdueBalances,
      icon: ClockAlert,
      title: plural(counts.overdueBalances, "liquidación vencida", "liquidaciones vencidas"),
      hint: "La pieza está lista y la clienta ya pasó su plazo sin recargo: se le está cobrando por cada día.",
      href: "/ordenes?vista=layaway&etapa=vencidas",
    },
    seesReturns && {
      key: "returns",
      count: counts.pendingReturns,
      icon: Undo2,
      title: plural(counts.pendingReturns, "devolución por responder", "devoluciones por responder"),
      hint: "Prometemos responder en 24 a 48 horas.",
      href: "/devoluciones",
    },
  ].filter((n): n is Notice => Boolean(n) && (n as Notice).count > 0);

  const total = totalAttention(counts);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHeader
        title="Avisos"
        subtitle={total > 0 ? `${plural(total, "cosa espera", "cosas esperan")} al equipo` : "Nada pendiente por ahora"}
        actions={
          <Button type="button" variant="outline" className="h-9 gap-1.5" onClick={counts.refresh}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Actualizar
          </Button>
        }
      />

      {notices.length > 0 ? (
        <ul className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
          {notices.map((notice) => (
            <li key={notice.key} className="border-b border-border last:border-b-0">
              <Link
                href={notice.href}
                className="flex min-h-16 items-center gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-chip-red text-chip-red-fg"
                >
                  <notice.icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{notice.title}</span>
                  <span className="block text-[13px] text-muted-foreground">{notice.hint}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-6 py-12 text-center">
          <BellOff className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-bold">Todo al día</p>
          <p className="max-w-sm text-[13px] text-muted-foreground">
            No hay mensajes sin responder, comprobantes por validar ni devoluciones esperando. Esta pantalla se actualiza sola.
          </p>
        </div>
      )}
    </div>
  );
}
