import { Panel } from "@/components/today/panels";

/**
 * «Con la tienda cerrada»: lo que ve la compradora cuando entra a pagar fuera
 * del horario. Copia el aviso real del pago de la tienda, con los días y horas
 * que se están editando ahora mismo (aunque todavía no se hayan guardado).
 */
export function ClosedStorePreview({ openDays }: { openDays: string }) {
  return (
    <Panel title="Con la tienda cerrada" subtitle="El catálogo y el carrito se ven; el pago muestra este aviso.">
      <div className="rounded-xl bg-muted/60 px-4 py-4 text-center">
        <p className="text-[13px] font-black tracking-tight uppercase">Pedidos cerrados por hoy</p>
        <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
          {openDays ? `Procesamos pedidos ${openDays}. ` : ""}Tu carrito te está esperando — vuelve en ese horario para completar tu compra.
        </p>
        <p className="mt-2 text-lg font-black tracking-tight text-primary tabular-nums">05:20:00</p>
        <span className="mt-2 inline-flex h-7 items-center rounded-full bg-primary px-3 text-xs font-bold text-primary-foreground">Volver al carrito</span>
      </div>
      <p className="text-xs text-muted-foreground">El reloj cuenta los minutos que faltan para volver a abrir (aquí, un ejemplo).</p>
    </Panel>
  );
}
