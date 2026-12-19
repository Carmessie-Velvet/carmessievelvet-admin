import { formatCurrency } from "@/lib/format-currency";
import { promisedDate } from "@/lib/lead-time";
import { TRANSFER_OPEN_STATUSES } from "@/lib/order-view";
import type { ApiOrder, ApiOrderPayment, OrderStatus } from "@/types/orders";

/**
 * Los cuatro momentos de un apartado por transferencia, de que lo registran hasta
 * que sale su envío. Cada uno dice quién lo mueve para que, de un vistazo, se
 * sepa si toca al equipo o espera a la clienta.
 */
export const TRANSFER_STEPS: { name: string; how: string }[] = [
  { name: "Anticipo", how: "Ella paga, tú validas" },
  { name: "Elaboración", how: "La marcas lista tú" },
  { name: "Liquidación", how: "Ella paga, tú validas" },
  { name: "Envío", how: "Como un pedido normal" },
];

const STEP_BY_STATUS: Partial<Record<OrderStatus, number>> = {
  AWAITING_DEPOSIT: 0,
  DEPOSIT_UNDER_REVIEW: 0,
  RESERVED: 1,
  READY: 2,
  BALANCE_UNDER_REVIEW: 2,
};

/** En cuál de {@link TRANSFER_STEPS} va un apartado abierto; `null` si ya no está abierto (liquidado o cancelado). */
export function transferStepIndex(status: OrderStatus): number | null {
  return STEP_BY_STATUS[status] ?? null;
}

export type NextTone = "dark" | "light" | "alert";

export interface TransferNextStep {
  /** `dark` = le toca al equipo; `light` = espera a la clienta; `alert` = algo está atrasado. */
  tone: NextTone;
  kicker: string;
  title: string;
  body: string;
  /** El comprobante que hay que validar, si lo hay. */
  reviewing: ApiOrderPayment | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function calendarDays(date: Date, now: Date): number {
  const a = new Date(date);
  a.setHours(0, 0, 0, 0);
  const b = new Date(now);
  b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / DAY_MS);
}

function long(date: Date): string {
  return date.toLocaleDateString("es-MX", { day: "numeric", month: "long" });
}

function inDays(days: number): string {
  if (days < 0) return `venció hace ${-days} ${-days === 1 ? "día" : "días"}`;
  if (days === 0) return "vence hoy";
  return `quedan ${days} ${days === 1 ? "día" : "días"}`;
}

/**
 * Pagó todo con el primer comprobante (artículos + envío): lo aprobado ya cubre el total
 * y el pedido ya trae su método de envío. No hay saldo que liquidar: al marcarla lista
 * pasa directo a «Pagada».
 */
export function isFullyPaid(order: Pick<ApiOrder, "payments" | "shippingMethod" | "total">): boolean {
  if (!order.shippingMethod) return false;
  const approved = (order.payments ?? []).filter((p) => p.status === "APPROVED").reduce((sum, p) => sum + p.amount, 0);
  return approved >= order.total - 0.005;
}

/** El comprobante más reciente que sigue por validar. */
export function paymentUnderReview(order: Pick<ApiOrder, "payments">): ApiOrderPayment | null {
  const pending = (order.payments ?? []).filter((p) => p.status === "UNDER_REVIEW");
  return pending.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())[0] ?? null;
}

/**
 * Qué sigue para un apartado abierto: el mismo formato de la tarjeta «Siguiente
 * paso» de un pedido normal (a quién le toca, qué hacer y por qué). `null` para un
 * apartado que ya no está abierto — ahí manda el flujo de un pedido normal.
 */
export function transferNextStep(order: ApiOrder, canOperate: boolean, now: Date = new Date()): TransferNextStep | null {
  if (order.paymentMode !== "TRANSFER" || !TRANSFER_OPEN_STATUSES.includes(order.status)) return null;

  const reviewing = paymentUnderReview(order);
  // El primer comprobante trae el envío cuando eligió pagar todo desde el inicio.
  const fullPlan = reviewing?.kind === "DEPOSIT" && (reviewing.shipping ?? 0) > 0;
  // Quien no opera órdenes (Atención al cliente) ve en qué va, sin acciones ni instrucciones.
  switch (order.status) {
    case "PENDING_APPROVAL":
      return {
        tone: "dark",
        kicker: "Por confirmar",
        title: canOperate ? "Revisa lo que pidió y confírmalo" : "Esperando que el equipo lo confirme",
        body: canOperate
          ? "Lo registró el asistente de WhatsApp a petición de la clienta. Compara las piezas y el total con la conversación: al confirmarlo se genera su enlace, se le mandan los datos para el anticipo y empieza a correr su plazo. Si no procede, recházalo: no se le avisa nada."
          : "Lo registró el asistente de WhatsApp y la clienta aún no sabe de él. Lo atiende el equipo de operación.",
        reviewing: null,
      };

    case "AWAITING_DEPOSIT":
      return {
        tone: "light",
        kicker: "Espera a la clienta",
        title: `Esperando su anticipo${order.depositAmount != null ? ` de ${formatCurrency(order.depositAmount)}` : ""}`,
        body:
          "Ya tiene su enlace para transferir y subir el comprobante; cuando lo suba, te aparece aquí para validarlo. Si perdió el enlace, genera uno nuevo (el anterior deja de funcionar).",
        reviewing: null,
      };

    case "DEPOSIT_UNDER_REVIEW":
      return {
        tone: canOperate ? "dark" : "light",
        kicker: canOperate ? "Te toca" : "Por validar",
        title: `${canOperate ? (fullPlan ? "Valida el pago completo" : "Valida el anticipo") : fullPlan ? "Pago completo por validar" : "Anticipo por validar"}${reviewing ? ` de ${formatCurrency(reviewing.amount)}` : ""}`,
        body: canOperate
          ? (fullPlan
              ? "Eligió pagar todo desde el inicio: ese monto incluye las piezas y su envío. "
              : "") +
            "Revisa en tu banco que la transferencia haya entrado por ese monto y que el comprobante coincida. Al aprobarlo, el pedido queda apartado y empieza a correr su plazo de elaboración" +
            (fullPlan ? "; no tendrá saldo que liquidar. " : ". ") +
            "Si no coincide, recházalo con el motivo: ella lo ve y sube otro."
          : "La clienta ya subió su comprobante. Lo atiende el equipo de operación.",
        reviewing,
      };

    case "RESERVED": {
      const paidInFull = isFullyPaid(order);
      const due = promisedDate(order);
      const days = due ? calendarDays(due, now) : null;
      const late = days !== null && days < 0;
      return {
        tone: late ? "alert" : canOperate ? "dark" : "light",
        kicker: late ? "Atrasado" : canOperate ? "Te toca" : "En elaboración",
        title: canOperate ? "En elaboración: márcala lista al terminarla" : "En elaboración",
        body:
          (due && days !== null ? `Entrega prometida: ${long(due)} (${inDays(days)}). ` : "") +
          (paidInFull
            ? canOperate
              ? "Ya pagó todo, envío incluido: al marcarla lista se le avisa por WhatsApp, el pedido pasa a «Pagada» y toca preparar su envío. No tiene nada que liquidar."
              : "Ya pagó todo, envío incluido. Cuando esté terminada, el equipo de operación prepara su envío."
            : canOperate
              ? "Al marcarla lista se le avisa a la clienta por WhatsApp que ya puede liquidar su saldo y empieza a correr su plazo."
              : "Cuando esté terminada, el equipo de operación le pide a la clienta que liquide."),
        reviewing: null,
      };
    }

    case "READY": {
      const dueAt = order.balanceDueAt ? new Date(order.balanceDueAt) : null;
      const days = dueAt ? calendarDays(dueAt, now) : null;
      const overdue = dueAt !== null && dueAt.getTime() < now.getTime();
      const forfeit = order.forfeitAt ? ` Si no liquida antes del ${long(new Date(order.forfeitAt))}, el apartado se cancela y pierde el anticipo.` : "";
      return {
        tone: overdue ? "alert" : "light",
        kicker: overdue ? "Pasó su plazo" : "Espera a la clienta",
        title: overdue ? "Si liquida ahora, ya paga recargo" : "Esperando que liquide su saldo",
        body:
          (dueAt && days !== null
            ? overdue
              ? `Su plazo sin recargo ${inDays(days)} (${long(dueAt)}).`
              : `Tiene hasta el ${long(dueAt)} para liquidar sin recargo (${inDays(days)}).`
            : "") +
          forfeit +
          " Ella elige su envío y sube el comprobante desde su enlace; cuando lo suba, te aparece aquí para validarlo.",
        reviewing: null,
      };
    }

    case "BALANCE_UNDER_REVIEW":
      return {
        tone: canOperate ? "dark" : "light",
        kicker: canOperate ? "Te toca" : "Por validar",
        title: `${canOperate ? "Valida la liquidación" : "Liquidación por validar"}${reviewing ? ` de ${formatCurrency(reviewing.amount)}` : ""}`,
        body: canOperate
          ? "Ese monto incluye el saldo, el envío que ella eligió y el recargo si lo hubo. Revisa en tu banco que haya entrado completo. Al aprobarlo, el pedido pasa a «Pagada» y toca preparar su envío."
          : "La clienta ya liquidó y subió su comprobante. Lo atiende el equipo de operación.",
        reviewing,
      };

    default:
      return null;
  }
}
