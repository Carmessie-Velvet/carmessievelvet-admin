"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Printer,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { orderService } from "@/services/order-service";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { canOperateOrders, canSeeBusinessFigures } from "@/lib/nav-access";
import { formatCurrency } from "@/lib/format-currency";
import { exportProductionReport } from "@/lib/export-production-report";
import { matchesDueFilter, type DueFilter } from "@/lib/lead-time";
import { apartadoNote } from "@/lib/apartado-row";
import { buildRepeatIndex, previousOrdersLabel } from "@/lib/repeat-customer";
import {
  compareByDue,
  DUE_TEXT_CLASS,
  isExpress,
  matchesTransferStage,
  orderSizes,
  parseTransferStage,
  shippingKindLabel,
  shippingPending,
  TRANSFER_OPEN_STATUSES,
  TRANSFER_STAGE_LABEL,
  type TransferStage,
  wasPaid,
} from "@/lib/order-view";
import { saveOrdersNav } from "@/lib/orders-nav";
import type { ApiOrder, OrderChannel, OrderPaymentMode } from "@/types/orders";
import { PageHeader } from "@/components/layout/PageHeader";
import { OrderStatusChip } from "@/components/orders/OrderStatusChip";
import { ExportProductionDialog } from "@/components/orders/ExportProductionDialog";
import { StatusChip } from "@/components/ui/status-chip";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { cn } from "@/lib/utils";

type ViewKey =
  | "active"
  | "paid"
  | "processing"
  | "shipped"
  | "delivered"
  | "returns"
  | "layaway"
  | "unpaid"
  | "off"
  | "all";

interface ViewDef {
  key: ViewKey;
  label: string;
  test: (order: ApiOrder, ctx: { pendingReturnIds: Set<string> }) => boolean;
}

const VIEWS: ViewDef[] = [
  {
    key: "active",
    label: "Activas",
    // Lo que sigue vivo: lo pagado por elaborar o enviar y los apartados que aún no se liquidan
    // (cada uno lleva su propio estado y, abajo, lo que falta para entregarlo o liquidarlo).
    test: (o) =>
      o.status === "PAID" ||
      o.status === "PROCESSING" ||
      (o.paymentMode === "TRANSFER" && TRANSFER_OPEN_STATUSES.includes(o.status)),
  },
  { key: "paid", label: "Pagadas", test: (o) => o.status === "PAID" },
  { key: "processing", label: "En proceso", test: (o) => o.status === "PROCESSING" },
  { key: "shipped", label: "Enviadas", test: (o) => o.status === "SHIPPED" },
  { key: "delivered", label: "Entregadas", test: (o) => o.status === "DELIVERED" },
  { key: "returns", label: "Con devolución", test: (o, ctx) => ctx.pendingReturnIds.has(o.id) },
  {
    key: "layaway",
    label: "Apartados",
    test: (o) => o.paymentMode === "TRANSFER" && TRANSFER_OPEN_STATUSES.includes(o.status),
  },
  { key: "unpaid", label: "Sin pagar", test: (o) => o.status === "PENDING" },
  {
    key: "off",
    label: "Canceladas",
    test: (o) => o.status === "CANCELLED" || o.status === "REFUNDED" || o.status === "PARTIALLY_REFUNDED",
  },
  { key: "all", label: "Todas", test: () => true },
];

const SHIP_OPTIONS: { key: "all" | "ex" | "std"; label: string; short: string; sub: string }[] = [
  { key: "all", label: "Todos los envíos", short: "Todos", sub: "Express y Estándar" },
  { key: "ex", label: "Express · Estafeta", short: "Express", sub: "La guía se genera aquí" },
  { key: "std", label: "Estándar · Correos", short: "Estándar", sub: "Tú la marcas hasta Enviada" },
];

const DUE_OPTIONS: { key: DueFilter; label: string }[] = [
  { key: "any", label: "Entrega: cualquiera" },
  { key: "late", label: "Atrasadas" },
  { key: "thisWeek", label: "Vencen esta semana" },
  { key: "nextWeek", label: "Vencen la próxima" },
];

const PAGE_SIZES = [10, 25, 50];

type SortKey = "recent" | "oldest" | "due" | "totalDesc" | "totalAsc";

/** `label` va en el menú; `hint` completa «Mostrando 1–10 de 40 · …» al pie de la lista. */
const SORT_OPTIONS: { key: SortKey; label: string; hint: string }[] = [
  { key: "recent", label: "Más recientes", hint: "las más recientes primero" },
  { key: "oldest", label: "Más antiguas", hint: "las más antiguas primero" },
  { key: "due", label: "Entrega más próxima", hint: "primero las que vencen antes" },
  { key: "totalDesc", label: "Total: de mayor a menor", hint: "las de mayor total primero" },
  { key: "totalAsc", label: "Total: de menor a mayor", hint: "las de menor total primero" },
];

/** Cuándo se hizo el pedido, para ordenar por fecha. */
function createdTime(order: ApiOrder): number {
  return new Date(order.createdAt).getTime();
}

function compareOrders(a: ApiOrder, b: ApiOrder, sort: SortKey, now: Date): number {
  switch (sort) {
    case "recent":
      return createdTime(b) - createdTime(a);
    case "oldest":
      return createdTime(a) - createdTime(b);
    case "due":
      return compareByDue(a, b, now);
    case "totalDesc":
      return b.total - a.total || createdTime(b) - createdTime(a);
    case "totalAsc":
      return a.total - b.total || createdTime(b) - createdTime(a);
  }
}

/** «6 dic» (con el año si no es el actual) — el día en que se hizo el pedido. */
function orderedOn(order: ApiOrder, now: Date): string {
  const d = new Date(order.createdAt);
  return d.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}


/** Fecha en que se pagó la orden (o se hizo, si falta), como `YYYY-MM-DD` local — para el filtro por rango. */
function paidDay(order: ApiOrder): string {
  const d = new Date(order.paidAt ?? order.createdAt);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Si la orden coincide con lo escrito en el buscador (`q` ya en minúsculas y sin espacios a los lados). */
function matchesQuery(order: ApiOrder, q: string): boolean {
  // El teléfono se teclea a mano («+52 55 1234 5678»): se compara también solo con dígitos.
  const phone = order.customerPhone ?? order.shippingAddress?.phone ?? "";
  return [
    phone,
    phone.replace(/\D/g, ""),
    order.orderNumber,
    order.temporaryOrderNumber ?? "",
    order.email ?? "",
    order.shippingAddress?.fullName ?? order.customerName ?? "",
    order.trackingNumber ?? "",
    order.shipment?.trackingId ?? "",
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

/**
 * La lista admite un enlace con la vista ya elegida — `/ordenes?vista=paid&envio=ex`
 * (así abren las tarjetas de «Hoy»). Sin parámetros, arranca en «Activas» y con las
 * órdenes más recientes primero; `&orden=entrega` las pone por fecha prometida.
 */
export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      }
    >
      <OrdersView />
    </Suspense>
  );
}

function OrdersView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { confirm } = useConfirmDialog();
  const canOperate = canOperateOrders(user?.roles ?? []);
  // La suma de lo reembolsado es una cifra del negocio: solo Admin y Super Admin.
  const seesFigures = canSeeBusinessFigures(user?.roles ?? []);

  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [pendingReturnIds, setPendingReturnIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<ViewKey>(() => {
    const requested = searchParams.get("vista");
    // Un enlace con solo `?etapa=` (los avisos) abre directo en los apartados.
    return VIEWS.find((v) => v.key === requested)?.key ?? (parseTransferStage(searchParams.get("etapa")) ? "layaway" : "active");
  });
  // `?etapa=` deja solo los apartados que esperan algo del equipo (los avisos de la campana).
  const [stage, setStage] = useState<TransferStage | null>(() => parseTransferStage(searchParams.get("etapa")));
  const [shipFilter, setShipFilter] = useState<"all" | "ex" | "std">(() => {
    const requested = searchParams.get("envio");
    return requested === "ex" || requested === "std" ? requested : "all";
  });
  const [sort, setSort] = useState<SortKey>(() => {
    const requested = searchParams.get("orden");
    return requested === "entrega" ? "due" : "recent";
  });
  // `?buscar=` abre la lista ya filtrada (así llega «Ver pedidos» desde Conversaciones).
  const [query, setQuery] = useState(() => searchParams.get("buscar") ?? "");
  const [dueFilter, setDueFilter] = useState<DueFilter>("any");
  const [productFilter, setProductFilter] = useState("ALL");
  const [sizeFilter, setSizeFilter] = useState("ALL");
  const [showMore, setShowMore] = useState(false);
  const [paidFrom, setPaidFrom] = useState("");
  const [paidTo, setPaidTo] = useState("");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [couponFilter, setCouponFilter] = useState<"any" | "with" | "without">("any");
  const [customerFilter, setCustomerFilter] = useState<"any" | "first" | "returning">("any");
  const [paymentFilter, setPaymentFilter] = useState<OrderPaymentMode | "ALL">("ALL");
  const [channelFilter, setChannelFilter] = useState<OrderChannel | "ALL">("ALL");

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Las devoluciones pendientes no vienen dentro de la lista (la API solo
    // las pobla al abrir una orden): se piden aparte, solo a quien las ve.
    const canSeeReturns = canOperate;
    Promise.all([
      orderService.getOrders(),
      canSeeReturns ? orderService.getReturnRequests("PENDING").catch(() => []) : Promise.resolve([]),
    ])
      .then(([all, returns]) => {
        if (cancelled) return;
        setOrders(all);
        setPendingReturnIds(new Set(returns.map((o) => o.id)));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof ApiError ? err.message : "No se pudieron cargar las órdenes.");
      });
    return () => {
      cancelled = true;
    };
  }, [router, canOperate]);

  const [now] = useState(() => new Date());
  // Clientas que ya habían pedido (mismo teléfono o correo): una marca en su fila.
  const repeatIndex = useMemo(() => buildRepeatIndex(orders ?? []), [orders]);

  // Cuántas veces ha comprado cada correo (para «primera compra» / «ya había comprado»).
  const paidCountByEmail = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of orders ?? []) {
      if (!wasPaid(o) || !o.email) continue;
      const key = o.email.toLowerCase();
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [orders]);

  const productOptions = useMemo(
    () => [...new Set((orders ?? []).flatMap((o) => o.items.map((i) => i.productName)))].sort(),
    [orders]
  );
  const sizeOptions = useMemo(() => {
    const order = ["XS", "S", "M", "L", "XL"];
    return [...new Set((orders ?? []).flatMap((o) => orderSizes(o)))].sort(
      (a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b)
    );
  }, [orders]);
  const stateOptions = useMemo(
    () =>
      [
        ...new Set(
          (orders ?? [])
            .map((o) => o.shippingAddress?.state ?? o.shippingAddress?.stateCode)
            .filter((s): s is string => Boolean(s))
        ),
      ].sort((a, b) => a.localeCompare(b, "es")),
    [orders]
  );

  const ctx = useMemo(() => ({ pendingReturnIds }), [pendingReturnIds]);

  const viewCounts = useMemo(() => {
    const counts = {} as Record<ViewKey, number>;
    for (const v of VIEWS) counts[v.key] = (orders ?? []).filter((o) => v.test(o, ctx)).length;
    return counts;
  }, [orders, ctx]);

  // Buscar es para encontrar una orden concreta: con algo escrito en el buscador se
  // busca en todas, sin importar la vista, el tipo de envío ni los filtros.
  const searchTerm = query.trim().toLowerCase();
  const searching = searchTerm.length > 0;

  const filtered = useMemo(() => {
    const viewDef = VIEWS.find((v) => v.key === view) ?? VIEWS[0];
    return (orders ?? [])
      .filter((o) => {
        if (searchTerm) return matchesQuery(o, searchTerm);
        if (!viewDef.test(o, ctx)) return false;
        if (stage && !matchesTransferStage(o, stage, now)) return false;
        if (shipFilter === "ex" && !isExpress(o)) return false;
        if (shipFilter === "std" && (isExpress(o) || shippingPending(o))) return false;
        if (!matchesDueFilter(o, dueFilter, now)) return false;
        if (productFilter !== "ALL" && !o.items.some((i) => i.productName === productFilter)) return false;
        if (sizeFilter !== "ALL" && !orderSizes(o).includes(sizeFilter)) return false;
        if (paidFrom && paidDay(o) < paidFrom) return false;
        if (paidTo && paidDay(o) > paidTo) return false;
        if (
          stateFilter !== "ALL" &&
          (o.shippingAddress?.state ?? o.shippingAddress?.stateCode) !== stateFilter
        ) {
          return false;
        }
        if (couponFilter === "with" && !o.couponCode) return false;
        if (couponFilter === "without" && o.couponCode) return false;
        // Una orden de antes de los apartados no trae `paymentMode`/`channel`: es Stripe/Web.
        if (paymentFilter !== "ALL" && (o.paymentMode ?? "STRIPE") !== paymentFilter) return false;
        if (channelFilter !== "ALL" && (o.channel ?? "WEB") !== channelFilter) return false;
        if (customerFilter !== "any") {
          const bought = o.email ? (paidCountByEmail.get(o.email.toLowerCase()) ?? 0) : 0;
          // «Primera compra»: ninguna otra orden pagada de ese correo. «Ya había comprado»: tiene otra.
          const others = wasPaid(o) ? bought - 1 : bought;
          if (customerFilter === "first" && others > 0) return false;
          if (customerFilter === "returning" && others === 0) return false;
        }
        return true;
      })
      .sort((a, b) => compareOrders(a, b, sort, now));
  }, [
    orders,
    ctx,
    view,
    stage,
    sort,
    shipFilter,
    searchTerm,
    dueFilter,
    productFilter,
    sizeFilter,
    paidFrom,
    paidTo,
    stateFilter,
    couponFilter,
    customerFilter,
    paymentFilter,
    channelFilter,
    paidCountByEmail,
    now,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const stats = useMemo(() => {
    const all = orders ?? [];
    return {
      total: all.length,
      paid: all.filter((o) => o.status === "PAID" || o.status === "PROCESSING" || o.status === "SHIPPED" || o.status === "DELIVERED").length,
      off: all.filter((o) => ["CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(o.status)).length,
      refunded: all.reduce((sum, o) => sum + (o.refundedAmount ?? 0), 0),
    };
  }, [orders]);

  const activeFilters =
    (dueFilter !== "any" ? 1 : 0) +
    (productFilter !== "ALL" ? 1 : 0) +
    (sizeFilter !== "ALL" ? 1 : 0) +
    (paidFrom ? 1 : 0) +
    (paidTo ? 1 : 0) +
    (stateFilter !== "ALL" ? 1 : 0) +
    (couponFilter !== "any" ? 1 : 0) +
    (customerFilter !== "any" ? 1 : 0) +
    (paymentFilter !== "ALL" ? 1 : 0) +
    (channelFilter !== "ALL" ? 1 : 0);

  const advancedFilters = activeFilters - (dueFilter !== "any" ? 1 : 0) - (productFilter !== "ALL" ? 1 : 0) - (sizeFilter !== "ALL" ? 1 : 0);

  function resetPaging() {
    setPage(1);
    setSelected(new Set());
  }

  function clearFilters() {
    setDueFilter("any");
    setProductFilter("ALL");
    setSizeFilter("ALL");
    setPaidFrom("");
    setPaidTo("");
    setStateFilter("ALL");
    setCouponFilter("any");
    setCustomerFilter("any");
    setPaymentFilter("ALL");
    setChannelFilter("ALL");
    resetPaging();
  }

  function openOrder(order: ApiOrder) {
    const viewLabel = searching
      ? `Búsqueda «${query.trim()}»`
      : (VIEWS.find((v) => v.key === view)?.label ?? "Órdenes");
    // Las flechas del detalle recorren exactamente esta lista, con su filtro.
    saveOrdersNav({
      items: filtered.map((o) => ({ id: o.id, folio: o.orderNumber })),
      label: viewLabel,
    });
    router.push(`/ordenes/${order.id}`);
  }

  const selectedOrders = filtered.filter((o) => selected.has(o.id));
  const bulkProcessing = selectedOrders.filter((o) => !isExpress(o) && o.status === "PAID");
  const allOnPageSelected = pageRows.length > 0 && pageRows.every((o) => selected.has(o.id));

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) pageRows.forEach((o) => next.delete(o.id));
      else pageRows.forEach((o) => next.add(o.id));
      return next;
    });
  }

  async function handleBulkProcessing() {
    if (bulkProcessing.length === 0) return;
    const n = bulkProcessing.length;
    const ok = await confirm({
      title: `¿Marcar ${n} ${n === 1 ? "orden" : "órdenes"} como En proceso?`,
      description:
        `Son órdenes Estándar ya pagadas. A cada clienta se le manda el correo de «En empaquetado» y queda en el historial de cada orden. ` +
        `Las Express no se tocan: su estado avanza al generar la guía.`,
      confirmLabel: `Marcar ${n}`,
      cancelLabel: "Volver",
    });
    if (!ok) return;

    setBulkBusy(true);
    let done = 0;
    const failed: string[] = [];
    const updatedById = new Map<string, ApiOrder>();
    for (const order of bulkProcessing) {
      try {
        const updated = await orderService.updateOrderStatus(order.id, "PROCESSING");
        updatedById.set(order.id, updated);
        done += 1;
      } catch {
        failed.push(order.orderNumber);
      }
    }
    setOrders((prev) => (prev ?? []).map((o) => updatedById.get(o.id) ?? o));
    setSelected(new Set());
    setBulkBusy(false);
    if (done > 0) toast.success(`${done} ${done === 1 ? "orden marcada" : "órdenes marcadas"} En proceso.`);
    if (failed.length > 0) toast.error(`No se pudieron marcar: ${failed.join(", ")}.`);
  }

  async function handleExportSelection() {
    if (selectedOrders.length === 0) return;
    try {
      const count = await exportProductionReport(selectedOrders, {
        from: new Date(0),
        to: new Date(8.64e15),
        label: "Selección",
      });
      if (count === 0) {
        toast.warning("Ninguna de las órdenes elegidas entra en el reporte (sin pagar, canceladas o reembolsadas).");
      } else {
        toast.success(`Excel generado: ${count} ${count === 1 ? "orden" : "órdenes"} (selección).`);
      }
    } catch {
      toast.error("No se pudo generar el Excel.");
    }
  }

  const printHref = `/ordenes/imprimir?ids=${selectedOrders.map((o) => o.id).join(",")}`;

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Órdenes" />
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      </div>
    );
  }

  if (!orders) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Órdenes" subtitle="Cargando órdenes…" />
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      </div>
    );
  }

  const primarySelects = (
    <>
      <FilterSelect
        value={dueFilter}
        onChange={(v) => {
          setDueFilter(v as DueFilter);
          resetPaging();
        }}
        options={DUE_OPTIONS.map((d) => ({ value: d.key, label: d.label }))}
        width="w-full md:w-48"
      />
      <FilterSelect
        value={productFilter}
        onChange={(v) => {
          setProductFilter(v);
          resetPaging();
        }}
        options={[{ value: "ALL", label: "Producto: todos" }, ...productOptions.map((p) => ({ value: p, label: p }))]}
        width="w-full md:w-52"
        className="max-md:order-last max-md:col-span-2"
      />
      <FilterSelect
        value={sizeFilter}
        onChange={(v) => {
          setSizeFilter(v);
          resetPaging();
        }}
        options={[{ value: "ALL", label: "Talla: todas" }, ...sizeOptions.map((s) => ({ value: s, label: s }))]}
        width="w-full md:w-36"
      />
    </>
  );

  return (
    <div className="flex flex-col gap-3.5 md:gap-4">
      <PageHeader
        title="Órdenes"
        subtitle={`${stats.total} ${stats.total === 1 ? "orden" : "órdenes"} en total`}
        actions={
          canOperate ? (
            <div className="flex items-center gap-2">
              <Link href="/ordenes/nueva" className={cn(buttonVariants({ variant: "default" }), "h-9 md:h-8")}>
                Nuevo apartado
              </Link>
              <Button type="button" variant="outline" className="h-9 gap-1.5 md:h-8" onClick={() => setExportOpen(true)}>
                <Download className="size-4" />
                <span className="md:hidden">Exportar</span>
                <span className="hidden md:inline">Exportar producción (Excel)</span>
              </Button>
            </div>
          ) : undefined
        }
      />

      <Card
        className={cn("hidden divide-x divide-border py-0 md:grid", seesFigures ? "grid-cols-4" : "grid-cols-3")}
      >
        {[
          { label: "Total", value: String(stats.total) },
          { label: "Pagadas", value: String(stats.paid) },
          { label: "Canceladas o reembolsadas", value: String(stats.off) },
          ...(seesFigures ? [{ label: "Reembolsado", value: formatCurrency(stats.refunded) }] : []),
        ].map((st) => (
          <div key={st.label} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
            <p className="text-xs font-semibold text-muted-foreground">{st.label}</p>
            <p className="text-lg font-black tracking-tight">{st.value}</p>
          </div>
        ))}
      </Card>

      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:gap-2 md:overflow-visible md:px-0">
        {VIEWS.filter((v) => v.key !== "returns" || canOperate).map((v) => {
          // Mientras se busca no aplica ninguna vista; elegir una borra la búsqueda.
          const on = !searching && view === v.key;
          return (
            <button
              key={v.key}
              type="button"
              onClick={() => {
                setQuery("");
                setView(v.key);
                setStage(null);
                resetPaging();
              }}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
                on
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-line bg-card hover:bg-muted",
                searching && "text-muted-foreground"
              )}
            >
              {v.label} · {viewCounts[v.key]}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div
          className={cn(
            "grid w-full grid-cols-3 gap-1 rounded-xl bg-muted p-1 transition-opacity md:inline-flex md:w-auto",
            searching && "opacity-50"
          )}
        >
          {SHIP_OPTIONS.map((s) => {
            const on = shipFilter === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => {
                  setQuery("");
                  setShipFilter(s.key);
                  resetPaging();
                }}
                className={cn(
                  "flex h-8 items-center justify-center rounded-lg px-3 text-[13px] font-extrabold whitespace-nowrap transition-colors md:px-4",
                  on ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="md:hidden">{s.short}</span>
                <span className="hidden md:inline">{s.label}</span>
              </button>
            );
          })}
        </div>
        <p className="hidden text-xs text-muted-foreground md:block">
          {SHIP_OPTIONS.find((o) => o.key === shipFilter)?.sub}
        </p>
        <SortMenu
          value={sort}
          onChange={(next) => {
            setSort(next);
            resetPaging();
          }}
          className="ml-auto hidden md:inline-flex"
        />
      </div>

      <div className="flex items-center gap-2 md:flex-wrap">
        <div className="relative min-w-0 flex-1 md:min-w-60">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetPaging();
            }}
            placeholder="Folio, clienta, correo o guía"
            className="h-10 pl-9 md:h-9"
          />
        </div>
        <div className={cn("hidden items-center gap-2 transition-opacity md:flex", searching && "opacity-50")}>
          {primarySelects}
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 shrink-0 gap-1.5 px-3 md:h-9"
          aria-expanded={showMore}
          onClick={() => setShowMore((v) => !v)}
        >
          <SlidersHorizontal className="size-4" />
          <span className="md:hidden">Filtros</span>
          <span className="hidden md:inline">Más filtros</span>
          {activeFilters > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-[11px] leading-5 font-extrabold text-primary-foreground md:hidden">
              {activeFilters}
            </span>
          )}
          {advancedFilters > 0 && (
            <span className="hidden rounded-full bg-primary px-1.5 text-[11px] leading-5 font-extrabold text-primary-foreground md:inline">
              {advancedFilters}
            </span>
          )}
        </Button>
        <SortMenu
          compact
          value={sort}
          onChange={(next) => {
            setSort(next);
            resetPaging();
          }}
          className="md:hidden"
        />
      </div>

      {showMore && (
        <Card className={cn("gap-3 px-4 py-3.5 transition-opacity", searching && "opacity-50")}>
          <div className="grid grid-cols-2 gap-2 md:hidden">{primarySelects}</div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <label className="flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Pagada desde
              <Input
                type="date"
                value={paidFrom}
                max={paidTo || undefined}
                onChange={(e) => {
                  setPaidFrom(e.target.value);
                  resetPaging();
                }}
                className="h-10 md:h-9"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Hasta
              <Input
                type="date"
                value={paidTo}
                min={paidFrom || undefined}
                onChange={(e) => {
                  setPaidTo(e.target.value);
                  resetPaging();
                }}
                className="h-10 md:h-9"
              />
            </label>
            <div className="col-span-2 flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground sm:col-span-1">
              Estado de la República
              <FilterSelect
                value={stateFilter}
                onChange={(v) => {
                  setStateFilter(v);
                  resetPaging();
                }}
                options={[{ value: "ALL", label: "Todos" }, ...stateOptions.map((s) => ({ value: s, label: s }))]}
                width="w-full"
              />
            </div>
            <div className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Cupón
              <FilterSelect
                value={couponFilter}
                onChange={(v) => {
                  setCouponFilter(v as typeof couponFilter);
                  resetPaging();
                }}
                options={[
                  { value: "any", label: "Con o sin cupón" },
                  { value: "with", label: "Solo con cupón" },
                  { value: "without", label: "Solo sin cupón" },
                ]}
                width="w-full"
              />
            </div>
            <div className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Clienta
              <FilterSelect
                value={customerFilter}
                onChange={(v) => {
                  setCustomerFilter(v as typeof customerFilter);
                  resetPaging();
                }}
                options={[
                  { value: "any", label: "Todas" },
                  { value: "first", label: "Primera compra" },
                  { value: "returning", label: "Ya había comprado" },
                ]}
                width="w-full"
              />
            </div>
            <div className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Pago
              <FilterSelect
                value={paymentFilter}
                onChange={(v) => {
                  setPaymentFilter(v as OrderPaymentMode | "ALL");
                  resetPaging();
                }}
                options={[
                  { value: "ALL", label: "Todos los pagos" },
                  { value: "STRIPE", label: "Tarjeta (Stripe)" },
                  { value: "TRANSFER", label: "Transferencia" },
                ]}
                width="w-full"
              />
            </div>
            <div className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Canal
              <FilterSelect
                value={channelFilter}
                onChange={(v) => {
                  setChannelFilter(v as OrderChannel | "ALL");
                  resetPaging();
                }}
                options={[
                  { value: "ALL", label: "Todos los canales" },
                  { value: "WEB", label: "Web" },
                  { value: "WHATSAPP", label: "WhatsApp" },
                  { value: "INSTAGRAM", label: "Instagram" },
                  { value: "ADMIN", label: "Admin" },
                ]}
                width="w-full"
              />
            </div>
          </div>
          {activeFilters > 0 && (
            <div>
              <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                Quitar filtros
              </Button>
            </div>
          )}
        </Card>
      )}

      {stage && !searching && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          <span>
            Mostrando solo <strong className="font-bold text-foreground">{TRANSFER_STAGE_LABEL[stage].toLowerCase()}</strong>.
          </span>
          <button
            type="button"
            className="font-bold text-primary underline-offset-2 hover:underline"
            onClick={() => {
              setStage(null);
              resetPaging();
            }}
          >
            Ver todos los apartados
          </button>
        </p>
      )}

      {searching && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
          <span>
            Buscando en <strong className="font-bold text-foreground">todas las órdenes</strong>, sin la vista ni los
            filtros.
          </span>
          <button
            type="button"
            className="font-bold text-primary underline-offset-2 hover:underline"
            onClick={() => {
              setQuery("");
              resetPaging();
            }}
          >
            Borrar búsqueda
          </button>
        </p>
      )}

      {selected.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-primary/30 bg-chip-plum px-3.5 py-2.5 shadow-sm">
          <span className="mr-auto text-sm font-bold text-chip-plum-fg">
            {selected.size} {selected.size === 1 ? "orden seleccionada" : "órdenes seleccionadas"}
          </span>
          {canOperate && bulkProcessing.length > 0 && (
            <Button type="button" className="h-9 md:h-8" disabled={bulkBusy} onClick={handleBulkProcessing}>
              {bulkBusy && <Loader2 className="size-4 animate-spin" />}
              Marcar En proceso ({bulkProcessing.length} Estándar)
            </Button>
          )}
          <Link
            href={printHref}
            target="_blank"
            rel="noopener"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-sm font-semibold hover:bg-muted md:h-8"
          >
            <Printer className="size-4" />
            Imprimir resúmenes
          </Link>
          {canOperate && (
            <Button type="button" variant="outline" className="h-9 gap-1.5 md:h-8" onClick={handleExportSelection}>
              <Download className="size-4" />
              Exportar selección
            </Button>
          )}
          <Button type="button" variant="ghost" className="h-9 md:h-8" onClick={() => setSelected(new Set())}>
            Quitar selección
          </Button>
        </div>
      )}

      <Card className="overflow-hidden py-0">
        {filtered.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted-foreground">
            {orders && orders.length === 0
              ? "Todavía no hay órdenes."
              : searching
                ? `Ninguna orden coincide con «${query.trim()}».`
                : "Ninguna orden coincide con el filtro."}
          </p>
        ) : (
          /* Una fila por orden, con lo justo para ubicarla (como la lista de antes del
             rediseño). Lo demás —piezas, entrega prometida, guía, siguiente paso— está
             al abrirla. En teléfono la clienta va bajo el folio, el envío bajo el
             estado y la fecha bajo el total, para que quepa sin deslizar de lado. */
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="w-9 pl-3 md:w-10 md:pl-4">
                  <Checkbox
                    aria-label="Seleccionar todas las de esta página"
                    checked={allOnPageSelected}
                    onCheckedChange={togglePage}
                  />
                </TableHead>
                <TableHead>Orden</TableHead>
                <TableHead className="hidden md:table-cell">Clienta</TableHead>
                <TableHead className="hidden md:table-cell">Envío</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right md:text-left">Total</TableHead>
                <TableHead className="hidden pr-4 md:table-cell">Fecha</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((order) => {
                const isSel = selected.has(order.id);
                const customer = order.shippingAddress?.fullName ?? order.customerName ?? "—";
                const note = apartadoNote(order, now);
                const repeat = repeatIndex.get(order.id);
                const repeatTitle = repeat ? `Ya había pedido: ${previousOrdersLabel(repeat, 5)}` : undefined;
                return (
                  <TableRow
                    key={order.id}
                    tabIndex={0}
                    className={cn("cursor-pointer", isSel && "bg-chip-plum/50")}
                    onClick={() => openOrder(order)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") openOrder(order);
                    }}
                  >
                    <TableCell className="pl-3 md:pl-4" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        aria-label={`Seleccionar ${order.orderNumber}`}
                        checked={isSel}
                        onCheckedChange={() => toggleOne(order.id)}
                      />
                    </TableCell>
                    <TableCell className="py-2.5">
                      <p className="font-extrabold">{order.orderNumber}</p>
                      <p className="max-w-32 truncate text-xs text-muted-foreground md:hidden">{customer}</p>
                      {repeat && (
                        <p className="mt-0.5 text-[11px] font-bold text-primary md:hidden" title={repeatTitle}>
                          Recurrente
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden max-w-56 text-muted-foreground md:table-cell">
                      <p className="truncate">{customer}</p>
                      {repeat && (
                        <p className="truncate text-[11px] font-bold text-primary" title={repeatTitle}>
                          Recurrente · pidió antes: {previousOrdersLabel(repeat, 2)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <StatusChip tone={isExpress(order) ? "blue" : "neutral"} className="px-2.5 py-0.5 text-xs">
                        {shippingKindLabel(order)}
                      </StatusChip>
                    </TableCell>
                    <TableCell>
                      <OrderStatusChip status={order.status} className="px-2.5 py-0.5 text-xs" />
                      {note ? (
                        <p className={cn("mt-1 text-xs font-semibold", DUE_TEXT_CLASS[note.tone])}>{note.text}</p>
                      ) : (
                        <p className="mt-1 text-xs text-muted-foreground md:hidden">{shippingKindLabel(order)}</p>
                      )}
                    </TableCell>
                    <TableCell className="text-right md:text-left">
                      <p className="font-bold">{formatCurrency(order.total)}</p>
                      <p className="text-xs text-muted-foreground md:hidden">{orderedOn(order, now)}</p>
                    </TableCell>
                    <TableCell className="hidden pr-4 text-muted-foreground md:table-cell">
                      {orderedOn(order, now)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted-foreground">
          <p>
            Mostrando {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} de{" "}
            {filtered.length} · {SORT_OPTIONS.find((o) => o.key === sort)?.hint}
          </p>
          <div className="flex items-center gap-2">
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(v ? Number(v) : 10);
                resetPaging();
              }}
            >
              <SelectTrigger className="h-9 w-36 md:h-8">
                <SelectValue>{(v: string) => `${v} por página`}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZES.map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} por página
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-1 md:h-8"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft className="size-4" />
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-1 md:h-8"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
            >
              Siguiente
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      <p className="hidden text-xs text-muted-foreground md:block">
        Al abrir una orden puedes pasar a la anterior o a la siguiente de esta misma lista, con el filtro que tengas
        puesto.
      </p>

      {canOperate && (
        <ExportProductionDialog open={exportOpen} onOpenChange={setExportOpen} orders={orders} />
      )}
    </div>
  );
}

/** Cambia el orden de la lista. En teléfono es solo el ícono, para no quitarle lugar a la búsqueda. */
function SortMenu({
  value,
  onChange,
  compact,
  className,
}: {
  value: SortKey;
  onChange: (value: SortKey) => void;
  compact?: boolean;
  className?: string;
}) {
  const current = SORT_OPTIONS.find((o) => o.key === value) ?? SORT_OPTIONS[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Ordenar: ${current.label}`}
        className={cn(
          "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line bg-card text-[13px] font-bold transition-colors hover:bg-muted",
          compact ? "size-10" : "h-9 px-3",
          className
        )}
      >
        <ArrowUpDown className="size-4" aria-hidden="true" />
        {!compact && <span>Orden: {current.label}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-52">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as SortKey)}>
          {SORT_OPTIONS.map((o) => (
            <DropdownMenuRadioItem key={o.key} value={o.key} className="py-2 md:py-1">
              {o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
  width,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  width: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v ?? options[0]?.value ?? "")}>
      <SelectTrigger className={cn("h-10 md:h-9", width, className)}>
        <SelectValue>{(v: string) => options.find((o) => o.value === v)?.label ?? ""}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
