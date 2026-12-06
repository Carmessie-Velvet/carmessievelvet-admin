"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Tag } from "lucide-react";
import { couponService } from "@/services/coupon-service";
import { discountService } from "@/services/discount-service";
import { catalogService } from "@/services/catalog-service";
import { ApiError } from "@/lib/api-client";
import {
  couponMeta,
  couponValueLabel,
  discountMeta,
  discountName,
  isCouponExhausted,
  liveCouponsLine,
  liveDiscountsLine,
  percentLabel,
  promoStatus,
  type PromoStatus,
} from "@/lib/promo-view";
import { PageHeader } from "@/components/layout/PageHeader";
import { PromoRow } from "@/components/promos/PromoRow";
import { CouponForm } from "@/components/promos/CouponForm";
import { DiscountForm } from "@/components/promos/DiscountForm";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApiProduct } from "@/types/catalog";
import type { ApiCoupon } from "@/types/coupons";
import type { ApiProductDiscount } from "@/types/discounts";
import { cn } from "@/lib/utils";

type Tab = "coupons" | "discounts";

/** Los vigentes primero, luego lo que está por empezar, y al final lo apagado o terminado. */
const STATUS_RANK: Record<string, number> = { Vigente: 0, Programado: 1, Agotado: 2, Terminó: 3, Deshabilitado: 4 };

function bySortedStatus<T>(items: T[], statusOf: (item: T) => PromoStatus): T[] {
  return items
    .map((item, index) => ({ item, index, rank: STATUS_RANK[statusOf(item).label] ?? 5 }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}

/**
 * Promociones (rediseño 2026-12): los cupones (la compradora escribe un
 * código) y los descuentos (el precio baja solo) en una sola pantalla, con
 * pestañas. A la izquierda la lista, con su estado y cuánto se ha usado; a
 * la derecha el formulario, siempre a la vista en pantalla ancha. En teléfono
 * el formulario se abre con el botón de arriba. Lo ven el equipo con acceso
 * completo y Marketing.
 */
export default function PromotionsPage() {
  return (
    <Suspense fallback={null}>
      <Promotions />
    </Suspense>
  );
}

function Promotions() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>(searchParams.get("tab") === "descuentos" ? "discounts" : "coupons");
  const [coupons, setCoupons] = useState<ApiCoupon[] | null>(null);
  const [discounts, setDiscounts] = useState<ApiProductDiscount[] | null>(null);
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  /** Qué se está haciendo en el formulario: `null` = nada (en pantalla ancha se ve «nuevo»); `id: null` = nuevo. */
  const [formTarget, setFormTarget] = useState<{ tab: Tab; id: string | null } | null>(null);
  /** Para que el formulario vuelva a empezar limpio al cerrarlo o al guardar. */
  const [formKey, setFormKey] = useState(0);
  const [askDeleteId, setAskDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      couponService.getCoupons(),
      discountService.getDiscounts(),
      // Sin catálogo no se pueden elegir productos, pero cupones y descuentos se siguen viendo.
      catalogService.getProducts().catch(() => [] as ApiProduct[]),
    ])
      .then(([loadedCoupons, loadedDiscounts, loadedProducts]) => {
        if (cancelled) return;
        setCoupons(loadedCoupons);
        setDiscounts(loadedDiscounts);
        setProducts(loadedProducts);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(err instanceof Error ? err.message : "No se pudieron cargar las promociones.");
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  const sortedCoupons = useMemo(
    () => (coupons ? bySortedStatus(coupons, (c) => promoStatus(c, now, isCouponExhausted(c))) : null),
    [coupons, now]
  );
  const sortedDiscounts = useMemo(
    () => (discounts ? bySortedStatus(discounts, (d) => promoStatus(d, now)) : null),
    [discounts, now]
  );

  const target = formTarget && formTarget.tab === tab ? formTarget : null;
  const editingCoupon = tab === "coupons" && target?.id ? (coupons?.find((c) => c.id === target.id) ?? null) : null;
  const editingDiscount = tab === "discounts" && target?.id ? (discounts?.find((d) => d.id === target.id) ?? null) : null;

  function closeForm() {
    setFormTarget(null);
    setFormKey((k) => k + 1);
  }

  function openForm(id: string | null) {
    setFormTarget({ tab, id });
    setFormKey((k) => k + 1);
    // En teléfono el formulario queda arriba de la lista: se lleva la vista hasta él.
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  function changeTab(next: Tab) {
    setTab(next);
    setAskDeleteId(null);
    closeForm();
  }

  function upsert<T extends { id: string }>(list: T[] | null, saved: T): T[] {
    if (!list) return [saved];
    return list.some((item) => item.id === saved.id) ? list.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...list];
  }

  async function toggle(kind: Tab, id: string, enabled: boolean) {
    setBusyId(id);
    try {
      if (kind === "coupons") {
        const updated = await couponService.setCouponStatus(id, !enabled);
        setCoupons((prev) => upsert(prev, updated));
      } else {
        const updated = await discountService.setDiscountStatus(id, !enabled);
        setDiscounts((prev) => upsert(prev, updated));
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo cambiar el estado.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(kind: Tab, id: string) {
    setBusyId(id);
    try {
      if (kind === "coupons") {
        await couponService.deleteCoupon(id);
        setCoupons((prev) => prev?.filter((c) => c.id !== id) ?? prev);
      } else {
        await discountService.deleteDiscount(id);
        setDiscounts((prev) => prev?.filter((d) => d.id !== id) ?? prev);
      }
      setAskDeleteId(null);
      if (target?.id === id) closeForm();
      toast.success(kind === "coupons" ? "Cupón eliminado." : "Descuento eliminado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "No se pudo eliminar.");
    } finally {
      setBusyId(null);
    }
  }

  const loading = !error && (!coupons || !discounts);
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "coupons", label: "Cupones", count: coupons?.length ?? 0 },
    { key: "discounts", label: "Descuentos", count: discounts?.length ?? 0 },
  ];
  const liveLine = tab === "coupons" ? liveCouponsLine(coupons ?? []) : liveDiscountsLine(discounts ?? []);
  const newLabel = tab === "coupons" ? "Nuevo cupón" : "Nuevo descuento";
  const formOpenOnPhone = target !== null;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 md:gap-4">
      <PageHeader
        title="Promociones"
        subtitle="Cupones (la compradora escribe un código) y descuentos (el precio baja solo)."
        actions={
          <Button
            type="button"
            className="h-9 gap-1.5 px-3 md:h-8 lg:hidden"
            variant={formOpenOnPhone ? "outline" : "default"}
            onClick={() => (formOpenOnPhone ? closeForm() : openForm(null))}
          >
            {!formOpenOnPhone && <Plus className="size-4" aria-hidden="true" />}
            {formOpenOnPhone ? "Cerrar" : newLabel}
          </Button>
        }
      />

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      )}

      {coupons && discounts && (
        <>
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
            <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:gap-2 md:overflow-visible md:px-0" role="tablist">
              {tabs.map((t) => {
                const on = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => changeTab(t.key)}
                    className={cn(
                      "h-9 shrink-0 rounded-full border px-3 text-[13px] font-bold transition-colors md:h-8",
                      on ? "border-primary bg-primary text-primary-foreground" : "border-line bg-card hover:bg-muted"
                    )}
                  >
                    {t.label} · {t.count}
                  </button>
                );
              })}
            </div>
            <p className="text-[13px] text-muted-foreground md:max-w-[34rem] md:text-right">
              <span className="font-bold text-foreground">Así lo ve la clienta ahora:</span> {liveLine}
            </p>
          </div>

          <div className="grid gap-3.5 md:gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
            <div
              ref={formRef}
              className={cn("order-1 scroll-mt-4 lg:sticky lg:top-6 lg:order-2", target ? "block" : "hidden lg:block")}
            >
              {tab === "coupons" ? (
                <CouponForm
                  key={`c-${target?.id ?? "new"}-${formKey}`}
                  coupon={editingCoupon}
                  onClose={closeForm}
                  onSaved={(saved) => {
                    setCoupons((prev) => upsert(prev, saved));
                    closeForm();
                  }}
                />
              ) : (
                <DiscountForm
                  key={`d-${target?.id ?? "new"}-${formKey}`}
                  discount={editingDiscount}
                  discounts={discounts}
                  products={products}
                  now={now}
                  onClose={closeForm}
                  onSaved={(saved) => {
                    setDiscounts((prev) => upsert(prev, saved));
                    closeForm();
                  }}
                />
              )}
            </div>

            <div className="order-2 min-w-0 lg:order-1">
              {tab === "coupons" && sortedCoupons && (
                <>
                  {sortedCoupons.length === 0 ? (
                    <EmptyList text="Todavía no hay cupones." />
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {sortedCoupons.map((coupon) => (
                        <PromoRow
                          key={coupon.id}
                          value={couponValueLabel(coupon)}
                          title={coupon.code}
                          note={coupon.description}
                          meta={couponMeta(coupon, now)}
                          status={promoStatus(coupon, now, isCouponExhausted(coupon))}
                          enabled={coupon.enabled}
                          busy={busyId === coupon.id}
                          editing={target?.id === coupon.id}
                          confirmingDelete={askDeleteId === coupon.id}
                          onToggle={() => toggle("coupons", coupon.id, coupon.enabled)}
                          onEdit={() => openForm(coupon.id)}
                          onAskDelete={() => setAskDeleteId(coupon.id)}
                          onCancelDelete={() => setAskDeleteId(null)}
                          onDelete={() => remove("coupons", coupon.id)}
                        />
                      ))}
                    </ul>
                  )}
                </>
              )}

              {tab === "discounts" && sortedDiscounts && (
                <>
                  {sortedDiscounts.length === 0 ? (
                    <EmptyList text="Todavía no hay descuentos." />
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {sortedDiscounts.map((discount) => (
                        <PromoRow
                          key={discount.id}
                          value={percentLabel(discount.percentage)}
                          title={discountName(discount)}
                          meta={discountMeta(discount, now)}
                          status={promoStatus(discount, now)}
                          enabled={discount.enabled}
                          busy={busyId === discount.id}
                          editing={target?.id === discount.id}
                          confirmingDelete={askDeleteId === discount.id}
                          onToggle={() => toggle("discounts", discount.id, discount.enabled)}
                          onEdit={() => openForm(discount.id)}
                          onAskDelete={() => setAskDeleteId(discount.id)}
                          onCancelDelete={() => setAskDeleteId(null)}
                          onDelete={() => remove("discounts", discount.id)}
                        />
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function EmptyList({ text }: { text: string }) {
  return (
    <Card className="items-center gap-2 px-6 py-10 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Tag className="size-5" aria-hidden="true" />
      </span>
      <p className="text-sm font-bold">{text}</p>
      <p className="text-[13px] text-muted-foreground">Crea el primero con el formulario.</p>
    </Card>
  );
}
