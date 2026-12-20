"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Boxes } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { SectionIcon } from "@/components/ui/section-icon";
import { ApiError } from "@/lib/api-client";
import {
  canJoinShipment,
  isLiveLink,
  isPaidLink,
  liveJoinedOrders,
  pendingGroupOrders,
} from "@/lib/shipment-group";
import { orderService } from "@/services/order-service";
import type { ApiOrder, JoinShipmentCandidate } from "@/types/orders";

interface ShipmentGroupCardProps {
  order: ApiOrder;
  /** `SUPPORT` no opera: solo ve el estado del paquete. */
  canOperate: boolean;
  onOrderChange: (order: ApiOrder) => void;
}

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/**
 * Envío conjunto: varios apartados de la misma clienta que salen en un solo
 * paquete (máximo 5 prendas) con un solo envío. Cada pedido sigue su propio
 * anticipo y comprobantes; el base espera a que todos estén pagados para generar
 * la guía. Aquí se ve el paquete y se une o se separa un pedido (la clienta lo
 * pidió por mensaje antes — a ella se le avisa por WhatsApp y correo).
 */
export function ShipmentGroupCard({ order, canOperate, onOrderChange }: ShipmentGroupCardProps) {
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<JoinShipmentCandidate[] | null>(null);
  const { confirm } = useConfirmDialog();

  const base = order.shipWith ?? null;
  const joined = liveJoinedOrders(order);
  const inGroup = Boolean(base) || joined.length > 0;
  const canJoin = canJoinShipment(order);
  if (!inGroup && !(canOperate && canJoin)) return null;

  const pending = pendingGroupOrders(order);

  async function loadCandidates() {
    setBusy(true);
    try {
      const found = await orderService.getJoinCandidates(order.id);
      setCandidates(found);
      if (found.length === 0) toast.info("No hay otro pedido de esta clienta al que se pueda unir.");
    } catch (err) {
      toast.error(errorText(err, "No se pudieron consultar los pedidos."));
    } finally {
      setBusy(false);
    }
  }

  async function join(candidate: JoinShipmentCandidate) {
    const ok = await confirm({
      title: `¿Enviar junto con ${candidate.orderNumber}?`,
      description: `Los dos pedidos saldrán en un solo paquete con un solo envío. ${candidate.orderNumber} esperará a que este esté listo y pagado para generar la guía. Se le avisa a la clienta por WhatsApp y correo.`,
      confirmLabel: "Sí, unir",
      cancelLabel: "No",
    });
    if (!ok) return;
    setBusy(true);
    try {
      onOrderChange(await orderService.joinShipment(order.id, candidate.id));
      setCandidates(null);
      toast.success("Pedidos unidos en un solo envío.");
    } catch (err) {
      toast.error(errorText(err, "No se pudo unir el pedido."));
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    const isBase = joined.length > 0;
    const ok = await confirm({
      title: isBase ? "¿Deshacer el envío conjunto?" : "¿Separar este pedido del envío?",
      description: isBase
        ? "Cada pedido saldrá por separado. Quien no haya pagado envío por su cuenta lo pagará al liquidar."
        : "Este pedido saldrá por separado. Si el envío ya lo había pagado el otro pedido, aquí tendrá que pagarlo al liquidar.",
      confirmLabel: "Sí, separar",
      cancelLabel: "No",
    });
    if (!ok) return;
    setBusy(true);
    try {
      onOrderChange(await orderService.leaveShipment(order.id));
      toast.success("Pedido separado.");
    } catch (err) {
      toast.error(errorText(err, "No se pudo separar el pedido."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-3">
        <SectionIcon icon={Boxes} />
        <div className="min-w-0">
          <CardTitle>Envío conjunto</CardTitle>
          <CardDescription>
            {inGroup
              ? "Estos pedidos salen en un solo paquete, con un solo envío."
              : "Si la clienta ya tiene otro apartado sin enviar, pueden salir juntos y pagar un solo envío (máximo 5 prendas)."}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {base && (
          <div className="flex flex-col gap-1.5">
            <p>
              Se enviará junto con <strong>{base.orderNumber}</strong>
              {isLiveLink(base) ? "" : " (cancelado)"}.
            </p>
            <p className="text-muted-foreground">
              La guía se genera desde {base.orderNumber}, cuando todos los pedidos del paquete estén pagados.
            </p>
          </div>
        )}

        {joined.length > 0 && (
          <div className="flex flex-col gap-2">
            <p>
              Este es el pedido base: la guía sale desde aquí y <strong>espera a que todos estén pagados</strong>.
            </p>
            <ul className="flex flex-col gap-1">
              {joined.map((link) => (
                <li key={link.id} className="flex items-center gap-2">
                  <strong>{link.orderNumber}</strong>
                  <Badge variant={isPaidLink(link) ? "default" : "secondary"}>
                    {isPaidLink(link) ? "Pagado" : "Falta pago"}
                  </Badge>
                </li>
              ))}
            </ul>
            {pending.length > 0 && (
              <p className="text-chip-amber-fg">
                Falta que se pague {pending.map((link) => link.orderNumber).join(", ")} para generar la guía. Si no
                se va a esperar, sepáralo del envío.
              </p>
            )}
          </div>
        )}

        {canOperate && (
          <div className="flex flex-wrap gap-2">
            {inGroup && !order.shipment && (
              <Button variant="outline" disabled={busy} onClick={() => void leave()}>
                {joined.length > 0 ? "Deshacer envío conjunto" : "Separar de este envío"}
              </Button>
            )}
            {canJoin && candidates === null && (
              <Button variant="outline" disabled={busy} onClick={() => void loadCandidates()}>
                Unir a otro envío…
              </Button>
            )}
          </div>
        )}

        {canOperate && candidates && candidates.length > 0 && (
          <ul className="flex flex-col gap-2">
            {candidates.map((candidate) => (
              <li
                key={candidate.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2"
              >
                <span>
                  <strong>{candidate.orderNumber}</strong> · lleva {candidate.groupPieces} prenda
                  {candidate.groupPieces === 1 ? "" : "s"}, este suma {candidate.pieces}
                  {!candidate.fits && (
                    <span className="block text-chip-red-fg">
                      No cabe: el máximo es {candidate.maxPieces} prendas por envío.
                    </span>
                  )}
                </span>
                <Button size="sm" disabled={busy || !candidate.fits} onClick={() => void join(candidate)}>
                  Unir
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
