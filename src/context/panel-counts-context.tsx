"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/auth-context";
import { canAccessRoute } from "@/lib/nav-access";
import { orderService } from "@/services/order-service";
import { settingsService } from "@/services/settings-service";
import type { ApiStoreStatus } from "@/types/settings";

/**
 * Avisos que ve todo el panel (menú, barra de abajo del teléfono, campana):
 * cuántas devoluciones esperan respuesta y si la tienda está abierta ahora.
 * Se piden al entrar y cada minuto, y solo si el rol puede ver esa pantalla —
 * un rol sin acceso a Devoluciones ni siquiera hace la llamada.
 */
interface PanelCounts {
  pendingReturns: number;
  storeStatus: ApiStoreStatus | null;
  /** Vuelve a pedir los avisos (por ejemplo después de aprobar o rechazar una devolución). */
  refresh: () => void;
}

const PanelCountsContext = createContext<PanelCounts>({
  pendingReturns: 0,
  storeStatus: null,
  refresh: () => {},
});

const REFRESH_MS = 60_000;

export function PanelCountsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [pendingReturns, setPendingReturns] = useState(0);
  const [storeStatus, setStoreStatus] = useState<ApiStoreStatus | null>(null);
  const [tick, setTick] = useState(0);

  const roles = user?.roles;
  const seesReturns = !!roles && canAccessRoute("/devoluciones", roles);
  const seesStore = !!roles;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function load() {
      if (seesReturns) {
        try {
          const count = await orderService.countReturnRequests("PENDING");
          if (!cancelled) setPendingReturns(count);
        } catch {
          // Un aviso que falla no debe molestar: se reintenta en el siguiente minuto.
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
  }, [user, seesReturns, seesStore, tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const value = useMemo(
    () => ({ pendingReturns, storeStatus, refresh }),
    [pendingReturns, storeStatus, refresh]
  );

  return <PanelCountsContext.Provider value={value}>{children}</PanelCountsContext.Provider>;
}

export function usePanelCounts(): PanelCounts {
  return useContext(PanelCountsContext);
}
