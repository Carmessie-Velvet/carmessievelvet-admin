"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { enviatodoService } from "@/services/enviatodo-service";
import { shippingMethodService } from "@/services/shipping-method-service";
import { statsService } from "@/services/stats-service";
import { ApiError } from "@/lib/api-client";
import { SettingsHeader } from "@/components/settings/SettingsHeader";
import { ShippingMethodsPanel } from "@/components/shipping/ShippingMethodsPanel";
import { EnviatodoBalance } from "@/components/shipping/EnviatodoBalance";
import { PackagesPanel } from "@/components/shipping/PackagesPanel";
import { ShippingOriginPanel } from "@/components/shipping/ShippingOriginPanel";
import type { ApiEnviatodoPackage, ApiShippingMethod, ApiShippingOrigin, MxState } from "@/types/shipping";
import type { ApiEnviatodoBalance } from "@/types/stats";

function SectionLabel({ number, children }: { number: number; children: React.ReactNode }) {
  return (
    <h2 className="px-0.5 pt-1 text-[13px] font-black tracking-tight text-muted-foreground">
      {number} · {children}
    </h2>
  );
}

/**
 * Ajustes · Envíos y guías (rediseño 2026-12). Dos partes: primero, lo que
 * elige la compradora al pagar (los métodos de envío y su costo); después, lo
 * necesario para las guías automáticas de Estafeta vía Enviatodo — el saldo, la
 * dirección de origen y los paquetes. Reemplaza a las pantallas sueltas de
 * Métodos de envío y Envíos automatizados.
 */
export default function ShippingSettingsPage() {
  const router = useRouter();
  const [methods, setMethods] = useState<ApiShippingMethod[] | null>(null);
  const [states, setStates] = useState<MxState[]>([]);
  const [origin, setOrigin] = useState<ApiShippingOrigin | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [packages, setPackages] = useState<ApiEnviatodoPackage[] | null>(null);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [balance, setBalance] = useState<ApiEnviatodoBalance | null>(null);
  const [balanceFailed, setBalanceFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.all([shippingMethodService.getShippingMethods(), enviatodoService.getMxStates(), enviatodoService.getShippingOrigin()])
      .then(([loadedMethods, mxStates, fetchedOrigin]) => {
        if (cancelled) return;
        setMethods(loadedMethods);
        setStates(mxStates);
        setOrigin(fetchedOrigin);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setLoadError(err instanceof ApiError ? err.message : "No se pudo cargar la configuración de envíos.");
      });

    enviatodoService
      .getPackages()
      .then((data) => {
        if (!cancelled) setPackages(data);
      })
      .catch(() => {
        if (!cancelled) setPackagesError("No se pudieron cargar los paquetes de Enviatodo.");
      });

    statsService
      .getEnviatodoBalance()
      .then((data) => {
        if (!cancelled) setBalance(data);
      })
      .catch(() => {
        if (!cancelled) setBalanceFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 md:gap-4">
      <SettingsHeader subtitle="Lo que elige la compradora al pagar y lo necesario para generar guías." />

      {loadError && <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{loadError}</div>}

      {!loaded && !loadError && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {loaded && methods && (
        <>
          <SectionLabel number={1}>Lo que elige la compradora al pagar</SectionLabel>
          <ShippingMethodsPanel methods={methods} onChange={setMethods} />

          <SectionLabel number={2}>Para las guías automáticas (Express)</SectionLabel>
          <div className="grid gap-3.5 md:gap-4 lg:grid-cols-2 lg:items-start">
            <div className="flex min-w-0 flex-col gap-3.5 md:gap-4">
              <EnviatodoBalance balance={balance} failed={balanceFailed} />
              <PackagesPanel packages={packages} error={packagesError} onChange={setPackages} />
            </div>
            <ShippingOriginPanel origin={origin} states={states} onSaved={setOrigin} />
          </div>
        </>
      )}
    </div>
  );
}
