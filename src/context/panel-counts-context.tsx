"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { canAccessRoute, canOperateOrders } from "@/lib/nav-access";
import { assistantService } from "@/services/assistant-service";
import { orderService } from "@/services/order-service";
import { settingsService } from "@/services/settings-service";
import type { ApiStoreStatus } from "@/types/settings";

/**
 * Avisos que ve todo el panel (menú, barra de abajo del teléfono, campana):
 * qué espera una persona del equipo — mensajes de WhatsApp, devoluciones,
 * comprobantes por validar, apartados por confirmar y liquidaciones vencidas —
 * y si la tienda está abierta ahora.
 * Cada aviso se pide solo si el rol puede verlo y actuar sobre él: un rol sin
 * acceso a Devoluciones ni siquiera hace la llamada, y Atención al cliente (que
 * ve las órdenes pero no las opera) no recibe avisos de comprobantes.
 * Los mensajes se piden cada 30 s (la clienta espera, y WhatsApp solo deja
 * contestar 24 h); lo demás cada minuto. Además se piden todo de nuevo al volver
 * a la pestaña o a la app — en el teléfono es lo que más se nota.
 */
export interface PanelCounts {
  pendingReturns: number;
  /** Conversaciones de WhatsApp que pasaron a una persona y esperan respuesta. */
  pendingChats: number;
  /** Apartados que registró el asistente y esperan que una persona los confirme. */
  draftOrders: number;
  /** Comprobantes (de anticipo o de saldo) que la clienta subió y falta validar. */
  receiptsToReview: number;
  /** Apartados listos cuya clienta ya pasó su plazo sin recargo. */
  overdueBalances: number;
  storeStatus: ApiStoreStatus | null;
  /** Vuelve a pedir los avisos (por ejemplo después de aprobar o rechazar una devolución). */
  refresh: () => void;
}

const PanelCountsContext = createContext<PanelCounts>({
  pendingReturns: 0,
  pendingChats: 0,
  draftOrders: 0,
  receiptsToReview: 0,
  overdueBalances: 0,
  storeStatus: null,
  refresh: () => {},
});

const CHATS_REFRESH_MS = 30_000;
const REFRESH_MS = 60_000;

/** Lo que pide atención en Órdenes (apartados): lo que se confirma o se valida. */
export function ordersAttention(counts: Pick<PanelCounts, "draftOrders" | "receiptsToReview">): number {
  return counts.draftOrders + counts.receiptsToReview;
}

/** Todo lo que hoy espera a una persona del equipo (lo que cuenta la campana y el título de la pestaña). */
export function totalAttention(
  counts: Pick<PanelCounts, "pendingChats" | "pendingReturns" | "draftOrders" | "receiptsToReview" | "overdueBalances">
): number {
  return (
    counts.pendingChats +
    counts.pendingReturns +
    counts.draftOrders +
    counts.receiptsToReview +
    counts.overdueBalances
  );
}

export function PanelCountsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [pendingReturns, setPendingReturns] = useState(0);
  const [pendingChats, setPendingChats] = useState(0);
  const [draftOrders, setDraftOrders] = useState(0);
  const [receiptsToReview, setReceiptsToReview] = useState(0);
  const [overdueBalances, setOverdueBalances] = useState(0);
  const [storeStatus, setStoreStatus] = useState<ApiStoreStatus | null>(null);
  const [tick, setTick] = useState(0);

  const roles = user?.roles;
  const seesReturns = !!roles && canAccessRoute("/devoluciones", roles);
  const seesChats = !!roles && canAccessRoute("/conversaciones", roles);
  const seesTransferWork = !!roles && canAccessRoute("/ordenes", roles) && canOperateOrders(roles);
  const seesStore = !!roles;

  // Los mensajes, aparte y más seguido.
  useEffect(() => {
    if (!user || !seesChats) return;
    let cancelled = false;

    async function loadChats() {
      try {
        const summary = await assistantService.getSummary();
        if (!cancelled) setPendingChats(summary.needsAttention);
      } catch {
        // Un aviso que falla no debe molestar: se reintenta en el siguiente ciclo.
      }
    }

    void loadChats();
    const timer = window.setInterval(() => void loadChats(), CHATS_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [user, seesChats, tick]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      if (seesReturns) {
        try {
          const count = await orderService.countReturnRequests("PENDING");
          if (!cancelled) setPendingReturns(count);
        } catch {
          // Igual: se reintenta en el siguiente minuto.
        }
      }
      if (seesTransferWork) {
        try {
          const work = await orderService.getTransferWork();
          if (!cancelled) {
            setDraftOrders(work.drafts);
            setReceiptsToReview(work.receipts);
            setOverdueBalances(work.overdue);
          }
        } catch {
          // Igual.
        }
      }
      if (seesStore) {
        try {
          const status = await settingsService.getStoreStatus();
          if (!cancelled) setStoreStatus(status);
        } catch {
          // Igual: sin estado de la tienda el menú simplemente no muestra la tarjeta.
        }
      }
    }

    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [user, seesReturns, seesTransferWork, seesStore, tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  // Al volver a la pestaña (o a la app, en el teléfono) los números pueden llevar
  // minutos viejos: se piden de nuevo en ese momento en vez de esperar al reloj.
  useEffect(() => {
    if (!user) return;
    function onVisible() {
      if (document.visibilityState === "visible") refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [user, refresh]);

  // El conteo también va en el título de la pestaña — «(3) Carmessie Velvet…» —,
  // para verlo con el panel abierto en otra pestaña.
  const total = totalAttention({ pendingChats, pendingReturns, draftOrders, receiptsToReview, overdueBalances });
  useEffect(() => {
    const prefix = total > 0 ? `(${total}) ` : "";
    const strip = (title: string) => title.replace(/^\(\d+\)\s/, "");
    const apply = () => {
      const wanted = prefix + strip(document.title);
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    // Next vuelve a escribir (o cambia el elemento de) el título al navegar: se mira
    // el <head> entero y se reaplica el prefijo cada vez que cambia.
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      document.title = strip(document.title);
    };
  }, [total]);

  const value = useMemo(
    () => ({
      pendingReturns,
      pendingChats,
      draftOrders,
      receiptsToReview,
      overdueBalances,
      storeStatus,
      refresh,
    }),
    [pendingReturns, pendingChats, draftOrders, receiptsToReview, overdueBalances, storeStatus, refresh]
  );

  return <PanelCountsContext.Provider value={value}>{children}</PanelCountsContext.Provider>;
}

export function usePanelCounts(): PanelCounts {
  return useContext(PanelCountsContext);
}
