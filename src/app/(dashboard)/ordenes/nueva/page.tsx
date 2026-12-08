"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LinkNotice } from "@/components/orders/TransferOrderCard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/api-client";
import { formatCurrency } from "@/lib/format-currency";
import { canOperateOrders } from "@/lib/nav-access";
import { catalogService } from "@/services/catalog-service";
import { orderService } from "@/services/order-service";
import type { ApiProduct } from "@/types/catalog";
import type { ApiOrderLink, CreateManualOrderPayload } from "@/types/orders";

interface Line {
  key: number;
  productId: string;
  quantity: number;
  /** Producto simple: talla (y color si la talla ofrece varios). */
  size: string;
  color: string;
  /** Set: talla/color por prenda, indexadas por `componentId`. */
  selections: Record<string, { size: string; color: string }>;
}

const CHANNELS: { value: CreateManualOrderPayload["channel"]; label: string }[] = [
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "ADMIN", label: "Otro (alta del equipo)" },
];

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

let nextKey = 1;
const newLine = (): Line => ({ key: nextKey++, productId: "", quantity: 1, size: "", color: "", selections: {} });

/**
 * Alta manual de un apartado por transferencia (WhatsApp / Instagram). El
 * precio (descuentos y cupón) se congela aquí; la API devuelve el enlace de la
 * clienta una sola vez.
 */
export default function NuevoApartadoPage() {
  const router = useRouter();
  const { user } = useAuth();
  const canOperate = canOperateOrders(user?.roles ?? []);
  const [products, setProducts] = useState<ApiProduct[] | null>(null);
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState<CreateManualOrderPayload["channel"]>("WHATSAPP");
  const [couponCode, setCouponCode] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{ id: string; orderNumber: string; link: ApiOrderLink } | null>(null);

  useEffect(() => {
    if (!canOperate) return;
    catalogService
      .getProducts("active")
      .then(setProducts)
      .catch(() => toast.error("No se pudo cargar el catálogo."));
  }, [canOperate]);

  const byId = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);

  if (!canOperate) {
    return <p className="text-sm text-muted-foreground">Tu rol no puede dar de alta apartados.</p>;
  }

  function patchLine(key: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function toPayloadItem(line: Line): CreateManualOrderPayload["items"][number] | null {
    const product = byId.get(line.productId);
    if (!product || line.quantity < 1) return null;
    if (product.components.length > 0) {
      const selections = product.components.map((c) => ({
        componentId: c.id,
        size: line.selections[c.id]?.size ?? "",
        color: line.selections[c.id]?.color || undefined,
      }));
      if (selections.some((s) => !s.size)) return null;
      return { productId: product.id, quantity: line.quantity, selections };
    }
    if (!line.size) return null;
    return { productId: product.id, size: line.size, color: line.color || undefined, quantity: line.quantity };
  }

  const items = lines.map(toPayloadItem);
  const ready =
    items.every((i) => i !== null) && !!customerName.trim() && !!customerPhone.trim() && !submitting;

  async function submit() {
    setSubmitting(true);
    try {
      const result = await orderService.createManualOrder({
        items: items as NonNullable<(typeof items)[number]>[],
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        email: email.trim() || undefined,
        channel,
        couponCode: couponCode.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setCreated({ id: result.order.id, orderNumber: result.order.orderNumber, link: result.link });
      toast.success("Apartado creado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo crear el apartado.");
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Apartado {created.orderNumber} creado</h1>
        <p className="text-sm text-muted-foreground">
          Mándale este enlace a la clienta: ahí ve las instrucciones de transferencia y sube su comprobante.
        </p>
        <LinkNotice link={created.link} />
        <div className="flex gap-2">
          <Button onClick={() => router.push(`/ordenes/${created.id}`)}>Ver pedido</Button>
          <Link href="/ordenes" className={buttonVariants({ variant: "outline" })}>Volver a órdenes</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nuevo apartado</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pedido por transferencia (WhatsApp / Instagram). El precio, los descuentos y el cupón se congelan al crearlo.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Clienta</CardTitle>
          <CardDescription>El correo es opcional; sin él, la clienta usa su enlace.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nombre" id="customerName"><Input id="customerName" value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></Field>
          <Field label="Teléfono" id="customerPhone"><Input id="customerPhone" type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} /></Field>
          <Field label="Correo (opcional)" id="email"><Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Canal" id="channel">
            <select id="channel" className={selectClass} value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)}>
              {CHANNELS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Piezas</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {lines.map((line) => {
            const product = byId.get(line.productId);
            const isSet = (product?.components.length ?? 0) > 0;
            const sizes = product && !isSet ? [...new Set(product.variants.map((v) => v.size))] : [];
            const colors = product && !isSet && line.size
              ? [...new Set(product.variants.filter((v) => v.size === line.size && v.color).map((v) => v.color as string))]
              : [];
            return (
              <div key={line.key} className="flex flex-col gap-3 rounded-md border p-3">
                <div className="grid grid-cols-[1fr_6rem] gap-3">
                  <select className={selectClass} value={line.productId} onChange={(e) => patchLine(line.key, { productId: e.target.value, size: "", color: "", selections: {} })}>
                    <option value="">Elige un producto…</option>
                    {(products ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} — {formatCurrency(p.finalPrice)}</option>)}
                  </select>
                  <Input type="number" min={1} value={line.quantity} onChange={(e) => patchLine(line.key, { quantity: Math.max(1, Number(e.target.value) || 1) })} aria-label="Cantidad" />
                </div>
                {product && !isSet && (
                  <div className="grid grid-cols-2 gap-3">
                    <select className={selectClass} value={line.size} onChange={(e) => patchLine(line.key, { size: e.target.value, color: "" })}>
                      <option value="">Talla…</option>
                      {sizes.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    {colors.length > 1 && (
                      <select className={selectClass} value={line.color} onChange={(e) => patchLine(line.key, { color: e.target.value })}>
                        <option value="">Color…</option>
                        {colors.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    )}
                  </div>
                )}
                {product && isSet && product.components.map((c) => {
                  const compSizes = [...new Set(c.variants.map((v) => v.size))];
                  const sel = line.selections[c.id] ?? { size: "", color: "" };
                  const compColors = [...new Set(c.variants.filter((v) => v.size === sel.size && v.color).map((v) => v.color as string))];
                  return (
                    <div key={c.id} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-3">
                      <span className="text-sm">{c.name}</span>
                      <select className={selectClass} value={sel.size} onChange={(e) => patchLine(line.key, { selections: { ...line.selections, [c.id]: { size: e.target.value, color: "" } } })}>
                        <option value="">Talla…</option>
                        {compSizes.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      {compColors.length > 1 ? (
                        <select className={selectClass} value={sel.color} onChange={(e) => patchLine(line.key, { selections: { ...line.selections, [c.id]: { ...sel, color: e.target.value } } })}>
                          <option value="">Color…</option>
                          {compColors.map((col) => <option key={col} value={col}>{col}</option>)}
                        </select>
                      ) : <span />}
                    </div>
                  );
                })}
                {lines.length > 1 && (
                  <Button type="button" variant="ghost" size="sm" className="self-end" onClick={() => setLines((p) => p.filter((l) => l.key !== line.key))}>Quitar pieza</Button>
                )}
              </div>
            );
          })}
          <Button type="button" variant="outline" className="self-start" onClick={() => setLines((p) => [...p, newLine()])}>Agregar pieza</Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid grid-cols-1 gap-4 pt-6 sm:grid-cols-2">
          <Field label="Cupón (opcional)" id="coupon"><Input id="coupon" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} /></Field>
          <div className="sm:col-span-2"><Field label="Notas internas (opcional)" id="notes"><Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field></div>
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button disabled={!ready} onClick={() => void submit()}>{submitting ? "Creando…" : "Crear apartado"}</Button>
        <Link href="/ordenes" className={buttonVariants({ variant: "outline" })}>Cancelar</Link>
      </div>
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
