"use client";

import type { ApiOrder } from "@/types/orders";

const THANK_YOU_TITLE = "Gracias por elegir Carmessie";
const THANK_YOU_LINES = [
  "Diseñamos y producimos cada prenda pensando en que te sientas más bonita y especial cada vez que te la pongas.",
  "No es solo moda. Es feminidad, es confianza, es arte.",
  "Bienvenida a nuestro mundo.",
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Hoja de resumen de un pedido para meter dentro del paquete. Nunca lleva
 * precios ni notas internas (`adminNotes`) — la ve la compradora — solo lo que
 * ayuda a verificar el empaque: a quién va, qué lleva y en qué talla/color.
 * La usan la hoja de una orden y la de varias a la vez.
 */
export function OrderPrintSheet({
  order,
  onLogoReady,
  className,
}: {
  order: ApiOrder;
  onLogoReady?: () => void;
  className?: string;
}) {
  const address = order.shippingAddress;
  // Sin dirección no hay nada que enviar todavía (pedido apartado sin liquidar).
  if (!address) {
    return (
      <div className="p-8 text-sm text-neutral-600">
        Este pedido aún no tiene dirección de envío (se captura al liquidar el saldo).
      </div>
    );
  }
  const streetLine = [address.street, address.extNumber, address.intNumber && `Int. ${address.intNumber}`]
    .filter(Boolean)
    .join(" ");

  return (
      <main className={`mx-auto max-w-[8.5in] bg-white px-10 py-10 text-[13px] leading-relaxed text-neutral-900 shadow-sm print:max-w-none print:p-0 print:shadow-none ${className ?? ""}`}>
        <header className="flex items-start justify-between gap-6 border-b border-neutral-300 pb-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/carmessie-mark-ink.png"
            alt="Carmessie Velvet"
            className="h-10 w-auto"
            onLoad={onLogoReady}
            onError={onLogoReady}
          />
          <div className="text-right">
            <p className="text-xs font-medium tracking-[0.18em] text-neutral-500 uppercase">
              Resumen de pedido
            </p>
            <p className="mt-1 text-xl font-bold">{order.orderNumber}</p>
            <p className="text-xs text-neutral-500">{formatDate(order.createdAt)}</p>
          </div>
        </header>

        <section className="mt-6 grid grid-cols-2 gap-8">
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-neutral-500 uppercase">
              Enviar a
            </p>
            <p className="mt-1.5 font-semibold">{address.fullName}</p>
            <p>{streetLine}</p>
            <p>{address.suburb}</p>
            <p>
              {address.city}
              {address.state ? `, ${address.state}` : ""} · C.P. {address.postalCode}
            </p>
            {address.reference && (
              <p className="mt-1 text-neutral-600">Referencia: {address.reference}</p>
            )}
            <p className="mt-1">Tel. {address.phone}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-neutral-500 uppercase">
              Envío
            </p>
            <p className="mt-1.5">{order.shippingMethodDescription ?? order.shippingMethod}</p>
            {order.carrier && <p className="text-neutral-600">Paquetería: {order.carrier}</p>}
          </div>
        </section>

        <section className="mt-7">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-neutral-400 text-left text-[11px] tracking-[0.14em] text-neutral-500 uppercase">
                <th className="py-2 font-medium">Artículo</th>
                <th className="py-2 font-medium">Talla / color</th>
                <th className="py-2 text-right font-medium">Cant.</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-b border-neutral-200 align-top break-inside-avoid">
                  <td className="py-2.5 pr-4">
                    <p className="font-medium">{item.productName}</p>
                    {item.productSku && (
                      <p className="text-[11px] text-neutral-500">{item.productSku}</p>
                    )}
                  </td>
                  <td className="py-2.5 pr-4">
                    {item.selections && item.selections.length > 0 ? (
                      <ul className="flex flex-col gap-0.5">
                        {item.selections.map((selection) => (
                          <li key={selection.id}>
                            {selection.componentName}: {selection.size}
                            {selection.color ? ` · ${selection.color}` : ""}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <>
                        {item.size ?? "—"}
                        {item.color ? ` · ${item.color}` : ""}
                      </>
                    )}
                  </td>
                  <td className="py-2.5 text-right">{item.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className="mt-12 border-t border-neutral-300 pt-6 text-center break-inside-avoid">
          <p className="text-base font-bold">{THANK_YOU_TITLE}</p>
          <div className="mx-auto mt-2 max-w-md text-neutral-600">
            {THANK_YOU_LINES.map((line) => (
              <p key={line} className="mt-1">
                {line}
              </p>
            ))}
          </div>
        </footer>
      </main>
  );
}
