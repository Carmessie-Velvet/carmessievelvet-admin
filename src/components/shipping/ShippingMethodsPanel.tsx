"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { shippingMethodService } from "@/services/shipping-method-service";
import { ApiError } from "@/lib/api-client";
import { isAutomatedShipping } from "@/types/orders";
import { Panel } from "@/components/today/panels";
import { StatusChip } from "@/components/ui/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { FIELD, Hint, ITEM } from "@/components/promos/form-bits";
import type { ApiShippingMethod } from "@/types/shipping";

const CODE_PATTERN = /^[A-Z0-9_-]{2,50}$/;

function pesosToMinor(pesos: string): number | null {
  if (!pesos.trim()) return null;
  const value = Number(pesos);
  if (Number.isNaN(value) || value < 0) return null;
  return Math.round(value * 100);
}

/** «$150» o «$149.50»: solo se muestran los centavos si los hay. */
function money(minor: number): string {
  if (minor === 0) return "Gratis";
  const pesos = minor / 100;
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: Number.isInteger(pesos) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(pesos);
}

/**
 * Los métodos de envío que la compradora puede elegir al pagar, con su costo.
 * El código no se puede cambiar una vez creado (la API no lo permite): si queda
 * mal se crea otro. Solo «EXPRESS» genera la guía desde el admin; cualquier otro
 * método se mueve a mano.
 */
export function ShippingMethodsPanel({
  methods,
  onChange,
}: {
  methods: ApiShippingMethod[];
  onChange: (methods: ApiShippingMethod[]) => void;
}) {
  const { confirm } = useConfirmDialog();

  const [formOpen, setFormOpen] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  function closeForm() {
    setFormOpen(false);
    setNewCode("");
    setNewPrice("");
    setNewDescription("");
  }

  async function handleCreate() {
    const code = newCode.trim().toUpperCase();
    const priceMinor = pesosToMinor(newPrice);

    if (!CODE_PATTERN.test(code)) {
      toast.error("El código debe tener de 2 a 50 letras, números, guiones o guiones bajos.");
      return;
    }
    if (priceMinor === null) {
      toast.error("Escribe un costo válido.");
      return;
    }

    setCreating(true);
    try {
      const created = await shippingMethodService.createShippingMethod({
        code,
        priceMinor,
        description: newDescription.trim() || undefined,
      });
      onChange([...methods, created]);
      closeForm();
      toast.success(`Método ${created.code} creado.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo crear el método de envío.");
    } finally {
      setCreating(false);
    }
  }

  function startEdit(method: ApiShippingMethod) {
    setEditingId(method.id);
    setEditPrice((method.priceMinor / 100).toString());
  }

  async function saveEdit(id: string) {
    const priceMinor = pesosToMinor(editPrice);
    if (priceMinor === null) {
      toast.error("Escribe un costo válido.");
      return;
    }

    setBusyId(id);
    try {
      const updated = await shippingMethodService.updateShippingMethodPrice(id, priceMinor);
      onChange(methods.map((m) => (m.id === id ? updated : m)));
      setEditingId(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo actualizar el costo.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(method: ApiShippingMethod) {
    const ok = await confirm({
      title: `¿Eliminar el método «${method.code}»?`,
      description: "Deja de aparecer al pagar. Las órdenes que ya lo eligieron no cambian.",
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;

    setBusyId(method.id);
    try {
      await shippingMethodService.deleteShippingMethod(method.id);
      onChange(methods.filter((m) => m.id !== method.id));
      toast.success("Método eliminado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo eliminar el método de envío.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Panel
      title="Métodos de envío"
      subtitle="Lo que elige la compradora al pagar. El código no cambia."
      action={
        !formOpen && (
          <Button type="button" variant="outline" className="h-9 gap-1.5 px-3 text-[13px] md:h-8" onClick={() => setFormOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Nuevo método
          </Button>
        )
      }
    >
      {formOpen && (
        <form
          className="flex flex-col gap-3 rounded-xl bg-muted/60 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreate();
          }}
        >
          <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1fr)_9rem_minmax(0,2fr)]">
            <div className={`${ITEM} flex flex-col`}>
              <label htmlFor="new-method-code" className="text-sm leading-none font-medium">
                Código <Hint>(no se puede cambiar)</Hint>
              </label>
              <Input id="new-method-code" className={FIELD} value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="EXPRESS" autoFocus autoComplete="off" />
            </div>
            <div className={`${ITEM} flex flex-col`}>
              <label htmlFor="new-method-price" className="text-sm leading-none font-medium">
                Costo <Hint>(MXN)</Hint>
              </label>
              <Input id="new-method-price" className={FIELD} type="number" min={0} step="0.01" inputMode="decimal" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="150" />
            </div>
            <div className={`${ITEM} col-span-2 flex flex-col md:col-span-1`}>
              <label htmlFor="new-method-description" className="text-sm leading-none font-medium">
                Descripción <Hint>(opcional)</Hint>
              </label>
              <Input id="new-method-description" className={FIELD} value={newDescription} onChange={(e) => setNewDescription(e.target.value)} placeholder="Estafeta, 2 a 5 días hábiles" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="h-9 md:h-8" disabled={creating} onClick={closeForm}>
              Cancelar
            </Button>
            <Button type="submit" className="h-9 gap-1.5 md:h-8" disabled={creating || !newCode.trim() || !newPrice.trim()}>
              {creating && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              Crear
            </Button>
          </div>
        </form>
      )}

      {methods.length === 0 ? (
        <p className="py-1 text-[13px] text-muted-foreground">Todavía no hay métodos de envío. Sin ellos, la compradora no puede terminar su compra.</p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {methods.map((method) => {
            const automated = isAutomatedShipping(method.code);
            const editing = editingId === method.id;
            const busy = busyId === method.id;
            return (
              <li key={method.id} className="flex flex-col gap-1.5 rounded-xl border border-line px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-black">{method.code}</span>
                    <StatusChip tone={automated ? "blue" : "neutral"} className="px-2 py-0.5 text-[11px]">
                      {automated ? "Guía automática" : "A mano"}
                    </StatusChip>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="size-8 shrink-0 px-0"
                    disabled={busy}
                    onClick={() => void handleDelete(method)}
                    aria-label={`Eliminar ${method.code}`}
                    title="Eliminar"
                  >
                    {busy && !editing ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="size-3.5 text-muted-foreground" aria-hidden="true" />}
                  </Button>
                </div>
                {method.description && <p className="text-xs leading-snug text-muted-foreground">{method.description}</p>}

                <div className="mt-0.5 flex h-9 items-center gap-1.5 md:h-8">
                  {editing ? (
                    <>
                      <span className="text-sm font-bold text-muted-foreground">$</span>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void saveEdit(method.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        aria-label={`Costo de ${method.code}`}
                        autoFocus
                        className="h-9 w-24 md:h-8"
                      />
                      <Button type="button" variant="outline" className="size-9 px-0 md:size-8" disabled={busy} onClick={() => void saveEdit(method.id)} aria-label="Guardar costo" title="Guardar">
                        {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Check className="size-3.5" aria-hidden="true" />}
                      </Button>
                      <Button type="button" variant="ghost" className="size-9 px-0 md:size-8" disabled={busy} onClick={() => setEditingId(null)} aria-label="Cancelar" title="Cancelar">
                        <X className="size-3.5" aria-hidden="true" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="text-base font-black tabular-nums">{money(method.priceMinor)}</span>
                      <Button type="button" variant="ghost" className="h-9 gap-1.5 px-2 text-[13px] text-muted-foreground md:h-8" disabled={busy} onClick={() => startEdit(method)} aria-label={`Cambiar el costo de ${method.code}`}>
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Cambiar precio
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-xs text-muted-foreground">Solo EXPRESS genera guía desde el admin. Cualquier otro método se mueve a mano.</p>
    </Panel>
  );
}
