import { cn } from "@/lib/utils";

const NAMES = ["Pagada", "En proceso", "Enviada", "Entregada"];

/** Quién mueve cada paso, según el tipo de envío — el mismo texto del diseño. */
const HOW_EXPRESS = ["La confirma el pago", "Al generar la guía", "Sola, según Estafeta", "Sola, según Estafeta"];
const HOW_STANDARD = ["La confirma el pago", "La marcas tú", "La marcas tú, con número", "Marcada a mano"];

/**
 * Las barras de avance de una orden pagada: en cuál va y quién mueve cada paso.
 * En Estándar «Entregada» no se muestra (rara vez se confirma a mano y el
 * último paso real es «Enviada»); aparece solo si la orden ya está entregada.
 */
export function OrderProgress({
  stepIndex,
  express,
}: {
  /** 0 = Pagada … 3 = Entregada. */
  stepIndex: number;
  express: boolean;
}) {
  const how = express ? HOW_EXPRESS : HOW_STANDARD;
  const steps = NAMES.map((name, k) => ({ name, how: how[k], k })).filter(
    (s) => express || s.k < 3 || stepIndex === 3
  );
  return (
    <ol className="grid gap-2 md:gap-3" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((s) => (
        <li key={s.name} className="flex flex-col gap-1" aria-current={s.k === stepIndex ? "step" : undefined}>
          <span
            className={cn("block h-1.5 rounded-full md:h-2", s.k <= stepIndex ? "bg-primary" : "bg-line/50")}
            aria-hidden
          />
          <span className={cn("text-[13px] whitespace-nowrap md:text-sm", s.k <= stepIndex ? "font-extrabold" : "font-medium text-muted-foreground")}>
            {s.name}
          </span>
          <span className="hidden text-xs text-muted-foreground sm:block">{s.how}</span>
        </li>
      ))}
    </ol>
  );
}
