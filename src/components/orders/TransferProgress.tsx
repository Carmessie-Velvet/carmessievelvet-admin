import { TRANSFER_STEPS } from "@/lib/transfer-flow";
import { cn } from "@/lib/utils";

/**
 * Las barras de avance de un apartado abierto: en cuál de los cinco momentos va y
 * quién mueve cada uno. Mismo estilo que `OrderProgress` de un pedido normal; en
 * teléfono los cinco nombres no caben en una fila, así que ahí solo se nombra el
 * momento actual debajo de las barras.
 */
export function TransferProgress({ stepIndex }: { stepIndex: number }) {
  const current = TRANSFER_STEPS[stepIndex];
  return (
    <div className="flex flex-col gap-2">
      <ol className="grid gap-2 md:gap-3" style={{ gridTemplateColumns: `repeat(${TRANSFER_STEPS.length}, minmax(0, 1fr))` }}>
        {TRANSFER_STEPS.map((step, k) => (
          <li key={step.name} className="flex flex-col gap-1" aria-current={k === stepIndex ? "step" : undefined}>
            <span
              className={cn("block h-1.5 rounded-full md:h-2", k <= stepIndex ? "bg-primary" : "bg-line/50")}
              aria-hidden
            />
            <span
              className={cn(
                "hidden text-[13px] whitespace-nowrap sm:block md:text-sm",
                k <= stepIndex ? "font-extrabold" : "font-medium text-muted-foreground"
              )}
            >
              {step.name}
            </span>
            <span className="hidden text-xs text-muted-foreground sm:block">{step.how}</span>
          </li>
        ))}
      </ol>
      {current && (
        <p className="text-[13px] sm:hidden">
          <span className="font-extrabold">
            Paso {stepIndex + 1} de {TRANSFER_STEPS.length} · {current.name}
          </span>
          <span className="text-muted-foreground"> — {current.how}</span>
        </p>
      )}
    </div>
  );
}
