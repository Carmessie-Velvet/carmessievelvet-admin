"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Loader2, PackageSearch, Plus, Search } from "lucide-react";
import { catalogService } from "@/services/catalog-service";
import { orderService } from "@/services/order-service";
import { ApiError } from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { canAccessRoute } from "@/lib/nav-access";
import {
  buildProductSales,
  hasNoStock,
  hasSoldOutSizes,
  productColors,
  type SizeGroup,
  type SizeOption,
} from "@/lib/product-view";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProductListCard } from "@/components/products/ProductListCard";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ApiCategory, ApiProduct } from "@/types/catalog";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;

type SortKey = "sold" | "newest" | "price";

const SORT_LABEL: Record<SortKey, string> = {
  sold: "Más vendidos primero",
  newest: "Más nuevos",
  price: "Precio, de menor a mayor",
};

/** `all`, un estado del producto o `cat:<id>` para una categoría. */
type FilterKey = "all" | "active" | "someOut" | "inactive" | "noSales" | `cat:${string}`;

function matchesQuery(product: ApiProduct, query: string): boolean {
  const haystack = [product.name, product.sku, product.category.name, ...productColors(product)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query.toLowerCase());
}

/**
 * Productos (rediseño 2026-12): el catálogo como tarjetas (filas en teléfono)
 * con su estado a la vista, filtros por categoría y estado, cuánto se ha
 * vendido y «Agotar talla» sin entrar a editar. Lo ven el equipo con acceso
 * completo y Marketing.
 */
export default function ProductsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const roles = user?.roles ?? [];
  // Marketing no ve órdenes ni ventas: a su navegador ni se piden (lo vendido
  // y lo que falta por coser salen de ellas), así la lista queda sin esas cifras.
  const seesOrders = canAccessRoute("/ordenes", roles);
  const [products, setProducts] = useState<ApiProduct[] | null>(null);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [salesByProduct, setSalesByProduct] = useState<ReturnType<typeof buildProductSales> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sort, setSort] = useState<SortKey>("sold");
  const [page, setPage] = useState(1);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;

    Promise.all([catalogService.getProducts("all"), catalogService.getCategories()])
      .then(([loadedProducts, loadedCategories]) => {
        if (cancelled) return;
        setProducts(loadedProducts);
        setCategories(loadedCategories);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof Error ? err.message : "No se pudo cargar el catálogo.");
      });

    // Lo vendido y lo que falta por coser sale de las órdenes. Si no se pueden
    // cargar (o este rol no las ve) la lista sigue igual, solo sin esas cifras.
    if (seesOrders) {
      orderService
        .getOrders()
        .then((orders) => {
          if (!cancelled) setSalesByProduct(buildProductSales(orders, now));
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [router, now, seesOrders]);

  const sold = (p: ApiProduct) => salesByProduct?.get(p.id)?.sold30 ?? 0;

  const filters = useMemo(() => {
    const all = products ?? [];
    const list: { key: FilterKey; label: string; test: (p: ApiProduct) => boolean }[] = [
      { key: "all", label: "Todos", test: () => true },
      ...categories.map((c) => ({
        key: `cat:${c.id}` as FilterKey,
        label: c.name,
        test: (p: ApiProduct) => p.category.id === c.id,
      })),
      { key: "active", label: "Activos", test: (p) => p.active },
      { key: "someOut", label: "Con tallas agotadas", test: (p) => hasSoldOutSizes(p) || hasNoStock(p) },
      { key: "inactive", label: "Inactivos", test: (p) => !p.active },
    ];
    if (salesByProduct) {
      list.push({ key: "noSales", label: "Sin ventas en 30 días", test: (p) => p.active && sold(p) === 0 });
    }
    return list.map((f) => ({ ...f, count: all.filter(f.test).length }));
    // `sold` solo depende de `salesByProduct`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, categories, salesByProduct]);

  // Sin ventas cargadas «Más vendidos» no aplica: se ve (y ordena) como «Más nuevos».
  const sortShown: SortKey = sort === "sold" && !salesByProduct ? "newest" : sort;

  const filtered = useMemo(() => {
    if (!products) return null;
    const test = filters.find((f) => f.key === filter)?.test ?? (() => true);
    const matching = products
      .map((product, index) => ({ product, index }))
      .filter(({ product }) => test(product) && (!query.trim() || matchesQuery(product, query.trim())));
    matching.sort((a, b) => {
      if (sort === "price") return a.product.finalPrice - b.product.finalPrice;
      if (sort === "sold") return sold(b.product) - sold(a.product) || a.index - b.index;
      // «Más nuevos»: el orden en que la API los entrega (del más nuevo al más viejo).
      return a.index - b.index;
    });
    return matching.map((m) => m.product);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, filters, filter, query, sort, salesByProduct]);

  const pageCount = filtered ? Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)) : 1;
  // Si el filtro deja `page` apuntando a una página que ya no existe, se ajusta aquí mismo.
  const currentPage = Math.min(page, pageCount);
  const paginated = filtered?.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  async function handleToggleSize(product: ApiProduct, group: SizeGroup, option: SizeOption) {
    try {
      await catalogService.setSoldOut(product.sku, {
        soldOut: !option.soldOut,
        size: option.size,
        color: option.color ?? undefined,
        componentId: group.componentId ?? undefined,
      });
      const fresh = await catalogService.getProduct(product.sku);
      setProducts((prev) => prev?.map((p) => (p.id === fresh.id ? fresh : p)) ?? prev);
      toast.success(
        `${product.name}: talla ${option.size}${option.color ? ` ${option.color}` : ""} ${option.soldOut ? "disponible otra vez" : "agotada"}.`
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo cambiar la talla.");
    }
  }

  const activeCount = products?.filter((p) => p.active).length ?? 0;
  const inactiveCount = (products?.length ?? 0) - activeCount;
  const outCount = products?.filter((p) => p.active && hasNoStock(p)).length ?? 0;

  return (
    <div className="flex flex-col gap-3.5 md:gap-4">
      <PageHeader
        title="Productos"
        subtitle={
          products
            ? `${products.length} en catálogo (${activeCount} ${activeCount === 1 ? "activo" : "activos"}, ${inactiveCount} ${inactiveCount === 1 ? "inactivo" : "inactivos"})`
            : error
              ? "No se pudo cargar el catálogo."
              : "Cargando catálogo…"
        }
        actions={
          <>
            {canAccessRoute("/categorias", roles) && (
              <Link href="/categorias" className={cn(buttonVariants({ variant: "outline" }), "h-9 px-3 md:h-8")}>
                Categorías
              </Link>
            )}
            <Link href="/productos/nuevo" className={cn(buttonVariants({ variant: "default" }), "h-9 gap-1.5 px-3 md:h-8")}>
              <Plus className="size-4" aria-hidden="true" />
              Nuevo producto
            </Link>
          </>
        }
      />

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {!products && !error && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {products && products.length > 0 && (
        <>
          <Card className="grid grid-cols-4 divide-x divide-border py-0">
            {[
              { label: "Productos", value: products.length },
              { label: "Activos", value: activeCount },
              { label: "Sin stock", value: outCount, alert: outCount > 0 },
              { label: "Categorías", value: categories.length },
            ].map((st) => (
              <div
                key={st.label}
                className="flex flex-col px-3 py-2 md:flex-row md:items-baseline md:justify-between md:gap-3 md:px-4 md:py-2.5"
              >
                <p className="order-2 text-[11px] font-semibold text-muted-foreground md:order-1 md:text-xs">{st.label}</p>
                <p className={cn("order-1 text-xl font-black tracking-tight md:order-2 md:text-lg", st.alert && "text-chip-red-fg")}>
                  {st.value}
                </p>
              </div>
            ))}
          </Card>

          <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
            <div className="relative min-w-0 flex-1 md:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por nombre, SKU, categoría o color…"
                className="h-10 pl-8 md:h-9"
              />
            </div>
            <Select value={sortShown} onValueChange={(v) => setSort((v as SortKey) ?? "sold")}>
              <SelectTrigger className="h-10 w-full md:h-9 md:w-52">
                <SelectValue>{(value: SortKey) => SORT_LABEL[value]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(SORT_LABEL) as SortKey[])
                  // Sin órdenes cargadas no hay nada que ordenar por ventas.
                  .filter((key) => key !== "sold" || salesByProduct)
                  .map((key) => (
                    <SelectItem key={key} value={key}>
                      {SORT_LABEL[key]}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:gap-2 md:overflow-visible md:px-0">
            {filters.map((f) => {
              const on = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setFilter(f.key);
                    setPage(1);
                  }}
                  className={cn(
                    "h-9 shrink-0 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
                    on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
                  )}
                >
                  {f.label} · {f.count}
                </button>
              );
            })}
          </div>
        </>
      )}

      {products && products.length === 0 && (
        <Card className="items-center gap-2 px-6 py-12 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <PackageSearch className="size-5" />
          </span>
          <p className="text-sm font-bold">Todavía no hay productos</p>
          <p className="text-[13px] text-muted-foreground">Crea el primero para empezar a armar el catálogo.</p>
          <Link href="/productos/nuevo" className={cn(buttonVariants({ variant: "default" }), "mt-1 h-9 gap-1.5 px-3")}>
            <Plus className="size-4" aria-hidden="true" />
            Nuevo producto
          </Link>
        </Card>
      )}

      {filtered && filtered.length === 0 && products && products.length > 0 && (
        <Card className="items-center px-6 py-10 text-center text-[13px] text-muted-foreground">
          {query.trim() ? <>Ningún producto coincide con “{query}”.</> : "Ningún producto coincide con el filtro."}
        </Card>
      )}

      {paginated && paginated.length > 0 && filtered && (
        <>
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-3 xl:grid-cols-4">
            {paginated.map((product) => (
              <ProductListCard
                key={product.id}
                product={product}
                sales={salesByProduct ? (salesByProduct.get(product.id) ?? { sold30: 0, toSew: 0 }) : undefined}
                canEdit
                onToggleSize={handleToggleSize}
              />
            ))}
          </ul>

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground md:text-[13px]">
              Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} de{" "}
              {filtered.length}
            </p>
            {pageCount > 1 && (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1 px-2.5 md:h-8"
                  disabled={currentPage <= 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1 px-2.5 md:h-8"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Siguiente
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
