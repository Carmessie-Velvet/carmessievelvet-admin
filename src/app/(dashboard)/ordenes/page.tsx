"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Package,
  PackageSearch,
  Search,
  Wallet,
} from "lucide-react";
import { orderService } from "@/services/order-service";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { canOperateOrders } from "@/lib/nav-access";
import { formatCurrency } from "@/lib/format-currency";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { StatCard } from "@/components/dashboard/StatCard";
import { ExportProductionDialog } from "@/components/orders/ExportProductionDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ApiOrder, OrderChannel, OrderPaymentMode, OrderStatus } from "@/types/orders";
import { ORDER_STATUS_LABEL, statusBadgeVariant } from "@/types/orders";

const PAYMENT_MODE_LABEL: Record<OrderPaymentMode, string> = {
  STRIPE: "Tarjeta (Stripe)",
  TRANSFER: "Transferencia",
};

const CHANNEL_LABEL: Record<OrderChannel, string> = {
  WEB: "Web",
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  ADMIN: "Admin",
};

const PAGE_SIZE = 10;

// Sin "PENDING" por default — son órdenes que nunca se pagaron (carrito
// abandonado en checkout). Se agrega a este mismo arreglo cuando el admin
// prende "Incluir pendientes" (ver `statusOptions`/`visibleOrders`), así
// también queda seleccionable en el filtro de estado, no solo visible.
const STATUS_OPTIONS: OrderStatus[] = [
  "PAID",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
  // Pedidos por transferencia (apartado).
  "AWAITING_DEPOSIT",
  "DEPOSIT_UNDER_REVIEW",
  "RESERVED",
  "READY",
  "BALANCE_UNDER_REVIEW",
];

export default function OrdersPage() {
  const router = useRouter();
  const { user } = useAuth();
  const canOperate = canOperateOrders(user?.roles ?? []);
  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "ALL">("ALL");
  const [shippingMethodFilter, setShippingMethodFilter] = useState<string>("ALL");
  const [paymentModeFilter, setPaymentModeFilter] = useState<OrderPaymentMode | "ALL">("ALL");
  const [channelFilter, setChannelFilter] = useState<OrderChannel | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  // Default = solo órdenes ya aprobadas (como antes). El admin lo prende
  // para auditar que ninguna orden se haya "perdido" — el Excel de
  // producción no se ve afectado por esto, sigue leyendo `orders` sin
  // filtrar y excluyendo PENDING por su cuenta (`export-production-report.ts`).
  const [includePending, setIncludePending] = useState(false);

  useEffect(() => {
    let cancelled = false;

    orderService
      .getOrders()
      .then((data) => {
        if (!cancelled) setOrders(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError("No se pudieron cargar las órdenes.");
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  // "PENDING" = nunca se pagó (carrito abandonado en checkout) — se excluye
  // de esta pantalla por completo (filtro, tabla, stats) salvo que el admin
  // prenda "Incluir pendientes", para poder auditar que ninguna orden real
  // se haya perdido sin que las pendientes ensucien la vista por default.
  const visibleOrders = useMemo(
    () =>
      includePending ? orders : orders?.filter((o) => o.status !== "PENDING") ?? null,
    [orders, includePending]
  );

  const statusOptions = useMemo(
    () => (includePending ? (["PENDING", ...STATUS_OPTIONS] as OrderStatus[]) : STATUS_OPTIONS),
    [includePending]
  );

  // Códigos de método de envío que existen de verdad en las órdenes ya
  // cargadas (no un catálogo hardcodeado) — el catálogo real vive en
  // /metodos-envio y puede crecer, así que el filtro se arma solo con lo
  // que ya se ve en la lista, mismo criterio que el resto de esta pantalla.
  const shippingMethodOptions = useMemo(() => {
    if (!visibleOrders) return [];
    // Un apartado sin liquidar todavía no tiene método de envío.
    return [...new Set(visibleOrders.map((o) => o.shippingMethod).filter(Boolean))].sort();
  }, [visibleOrders]);

  const filtered = useMemo(() => {
    if (!visibleOrders) return null;
    return visibleOrders.filter((order) => {
      if (statusFilter !== "ALL" && order.status !== statusFilter) return false;
      if (shippingMethodFilter !== "ALL" && order.shippingMethod !== shippingMethodFilter) {
        return false;
      }
      // Una orden de antes de los apartados no trae `paymentMode`/`channel`: es Stripe/Web.
      if (paymentModeFilter !== "ALL" && (order.paymentMode ?? "STRIPE") !== paymentModeFilter) {
        return false;
      }
      if (channelFilter !== "ALL" && (order.channel ?? "WEB") !== channelFilter) return false;
      if (!query.trim()) return true;
      const q = query.trim().toLowerCase();
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        (order.email ?? "").toLowerCase().includes(q) ||
        (order.shippingAddress?.fullName ?? "").toLowerCase().includes(q) ||
        (order.customerName ?? "").toLowerCase().includes(q)
      );
    });
  }, [visibleOrders, query, statusFilter, shippingMethodFilter, paymentModeFilter, channelFilter]);

  const stats = useMemo(() => {
    if (!visibleOrders) return null;
    return {
      total: visibleOrders.length,
      paid: visibleOrders.filter((o) => o.status === "PAID").length,
      cancelled: visibleOrders.filter((o) =>
        ["CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(o.status)
      ).length,
      refundedAmount: visibleOrders.reduce((sum, o) => sum + o.refundedAmount, 0),
    };
  }, [visibleOrders]);

  const pageCount = filtered ? Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)) : 1;
  // El filtro/búsqueda puede dejar `page` apuntando a una página que ya no
  // existe (ej. se filtraba en la página 3 y el resultado nuevo solo tiene
  // 1) — se ajusta acá mismo en vez de un efecto aparte.
  const currentPage = Math.min(page, pageCount);
  const paginated = filtered?.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Órdenes</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {visibleOrders
              ? `${visibleOrders.length} orden${visibleOrders.length === 1 ? "" : "es"} en total.`
              : error
                ? "No se pudieron cargar las órdenes."
                : "Cargando órdenes desde la API..."}
          </p>
        </div>
        {canOperate && (
          <Link href="/ordenes/nueva" className={buttonVariants({ variant: "default" })}>
            Nuevo apartado
          </Link>
        )}
        {/* Atención al cliente no exporta el reporte de producción: no es parte de lo suyo. */}
        {canOperate && visibleOrders && visibleOrders.length > 0 && (
          <Button type="button" variant="outline" className="gap-1.5" onClick={() => setExportOpen(true)}>
            <Download className="size-4" />
            Exportar producción
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard icon={Package} label="Total" value={stats?.total ?? null} tintIndex={0} />
        <StatCard icon={Package} label="Pagadas" value={stats?.paid ?? null} tintIndex={2} />
        <StatCard
          icon={Ban}
          label="Canceladas/reembolsadas"
          value={stats?.cancelled ?? null}
          tone={stats && stats.cancelled > 0 ? "warning" : "default"}
        />
        <StatCard
          icon={Wallet}
          label="Reembolsado"
          value={stats?.refundedAmount ?? null}
          money
          tone={stats && stats.refundedAmount > 0 ? "warning" : "default"}
        />
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {!visibleOrders && !error && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {/* Ojo con `orders` (sin filtrar) acá, no `visibleOrders` — si no
          quedan órdenes visibles bajo el scope actual (ej. todo lo que hay
          son pendientes y el toggle está apagado) el checkbox para
          activarlo igual tiene que poder verse, no solo cuando ya hay algo
          que mostrar en la tabla. */}
      {orders && orders.length > 0 && (
        <div className="flex flex-wrap gap-3">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por # de orden, email o nombre..."
              className="pl-8"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter((v as OrderStatus | "ALL") ?? "ALL");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue>
                {(value: OrderStatus | "ALL") =>
                  value === "ALL" ? "Todos los estados" : ORDER_STATUS_LABEL[value]
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los estados</SelectItem>
              {statusOptions.map((status) => (
                <SelectItem key={status} value={status}>
                  {ORDER_STATUS_LABEL[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Label className="rounded-md border border-input px-3 py-2 font-normal text-muted-foreground">
            <Checkbox
              checked={includePending}
              onCheckedChange={(checked) => {
                const next = checked === true;
                setIncludePending(next);
                // Si apaga el toggle mientras estaba filtrando justo por
                // "Pendiente", ese valor deja de existir en `statusOptions`
                // — se regresa a "Todos los estados" para no dejar el
                // Select apuntando a una opción que ya no está.
                if (!next && statusFilter === "PENDING") setStatusFilter("ALL");
                setPage(1);
              }}
              aria-label="Incluir pendientes"
            />
            Incluir pendientes
          </Label>
          <Select
            value={shippingMethodFilter}
            onValueChange={(v) => {
              setShippingMethodFilter(v ?? "ALL");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue>
                {(value: string) => (value === "ALL" ? "Todos los envíos" : value)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los envíos</SelectItem>
              {shippingMethodOptions.map((method) => (
                <SelectItem key={method} value={method}>
                  {method}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={paymentModeFilter}
            onValueChange={(v) => {
              setPaymentModeFilter((v as OrderPaymentMode | "ALL") ?? "ALL");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44">
              <SelectValue>
                {(value: OrderPaymentMode | "ALL") =>
                  value === "ALL" ? "Todos los pagos" : PAYMENT_MODE_LABEL[value]
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los pagos</SelectItem>
              <SelectItem value="STRIPE">{PAYMENT_MODE_LABEL.STRIPE}</SelectItem>
              <SelectItem value="TRANSFER">{PAYMENT_MODE_LABEL.TRANSFER}</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={channelFilter}
            onValueChange={(v) => {
              setChannelFilter((v as OrderChannel | "ALL") ?? "ALL");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue>
                {(value: OrderChannel | "ALL") =>
                  value === "ALL" ? "Todos los canales" : CHANNEL_LABEL[value]
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los canales</SelectItem>
              {(Object.keys(CHANNEL_LABEL) as OrderChannel[]).map((channel) => (
                <SelectItem key={channel} value={channel}>
                  {CHANNEL_LABEL[channel]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {visibleOrders && visibleOrders.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border py-16 text-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <PackageSearch className="size-5" />
          </span>
          {!includePending && orders && orders.length > 0 ? (
            <>
              <p className="text-sm font-medium">No hay órdenes aprobadas</p>
              <p className="text-sm text-muted-foreground">
                Hay {orders.length} orden{orders.length === 1 ? "" : "es"} pendiente
                {orders.length === 1 ? "" : "s"} por pagar — activa &quot;Incluir pendientes&quot;
                arriba para verlas.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium">Todavía no hay órdenes</p>
              <p className="text-sm text-muted-foreground">
                Van a aparecer acá en cuanto alguien compre en la tienda.
              </p>
            </>
          )}
        </div>
      )}

      {filtered && filtered.length === 0 && visibleOrders && visibleOrders.length > 0 && (
        <div className="rounded-lg border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          Ninguna orden coincide con el filtro.
        </div>
      )}

      {filtered && filtered.length > 0 && paginated && (
        <>
          <Card className="overflow-hidden py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Orden</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Envío</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Fecha</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium">
                      <Link href={`/ordenes/${order.id}`} className="hover:underline">
                        {order.orderNumber}
                      </Link>
                      {order.paymentMode === "TRANSFER" && (
                        <div className="text-xs font-normal text-muted-foreground">
                          Transferencia · {CHANNEL_LABEL[order.channel ?? "ADMIN"]}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {order.shippingAddress?.fullName ?? order.customerName ?? "—"}
                      <div className="text-xs">{order.email ?? "Sin correo"}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {order.shippingMethod ?? "—"}
                      {order.shippingMethodDescription && (
                        <div className="text-xs">{order.shippingMethodDescription}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusBadgeVariant(order.status)}>
                        {ORDER_STATUS_LABEL[order.status]}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatCurrency(order.total)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(order.createdAt).toLocaleDateString("es-MX")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {pageCount > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)} de {filtered.length}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft className="size-4" />
                  Anterior
                </Button>
                <span className="text-sm text-muted-foreground">
                  Página {currentPage} de {pageCount}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Siguiente
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <ExportProductionDialog open={exportOpen} onOpenChange={setExportOpen} orders={orders ?? []} />
    </div>
  );
}
