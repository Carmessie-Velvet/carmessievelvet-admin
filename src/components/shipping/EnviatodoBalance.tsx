"use client";

import { Loader2, Wallet } from "lucide-react";
import { formatCurrency } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import type { ApiEnviatodoBalance } from "@/types/stats";

/**
 * El saldo de la cuenta de Enviatodo, de donde se descuenta cada guía. Verde si
 * se pudo consultar; rojo si Enviatodo no respondió (así no se confunde «sin
 * respuesta» con «saldo en cero»).
 */
export function EnviatodoBalance({ balance, failed }: { balance: ApiEnviatodoBalance | null; failed: boolean }) {
  const down = failed || (balance !== null && !balance.available);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl px-4 py-3 md:px-5",
        balance === null && !failed ? "bg-muted" : down ? "bg-chip-red text-chip-red-fg" : "bg-chip-green text-chip-green-fg"
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card/70">
        {balance === null && !failed ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" /> : <Wallet className="size-4" aria-hidden="true" />}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-bold">Saldo Enviatodo</p>
        <p className="text-xl leading-tight font-black tracking-tight">
          {balance === null && !failed ? "…" : down ? "Sin respuesta" : formatCurrency(balance?.balance ?? 0, balance?.currency)}
        </p>
      </div>
      <p className="w-full text-xs leading-snug sm:ml-auto sm:w-auto sm:max-w-44 sm:text-right">
        {down ? "No se pudo consultar el saldo: Enviatodo no respondió." : balance ? "Se descuenta cada vez que generas una guía." : ""}
      </p>
    </div>
  );
}
