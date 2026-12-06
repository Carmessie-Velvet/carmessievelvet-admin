"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Trash2 } from "lucide-react";
import type { ApiCategory, ApiProduct } from "@/types/catalog";
import { catalogService } from "@/services/catalog-service";
import { ApiError } from "@/lib/api-client";
import { commonSizes } from "@/mocks/sizes";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { productEditFormSchema, type ProductEditFormValues } from "@/lib/product-schema";
import { Button, buttonVariants } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Panel } from "@/components/today/panels";
import { ExistingImagesManager } from "@/components/products/ExistingImagesManager";
import { ExistingVideoManager } from "@/components/products/ExistingVideoManager";
import { BasicsSection, SizesSection } from "@/components/products/ProductFormFields";
import { ProductPreviewAside } from "@/components/products/ProductPreviewAside";
import { ProductFormFooter, ProductFormLayout } from "@/components/products/ProductFormLayout";
import { cn } from "@/lib/utils";

function valuesFromProduct(product: ApiProduct): ProductEditFormValues {
  return {
    name: product.name,
    price: product.price,
    description: product.description ?? "",
    categoryId: product.category.id,
    sku: product.sku,
    color: product.color ?? "",
    active: product.active,
    madeToOrder: product.madeToOrder,
    // Uno por variante real, no uno por `commonSizes` — un producto puede
    // ofrecer la misma talla en más de un color (ver "Color" en el CLAUDE.md
    // de la API), así que forzar una sola fila por talla perdería el resto.
    // Sin variantes todavía (no debería pasar en un producto real, pero por
    // si acaso) cae a una fila vacía por talla, igual que un producto nuevo.
    variants: product.variants.length
      ? product.variants.map((v) => ({
          size: v.size,
          color: v.color ?? "",
          stock: v.stock,
          soldOut: v.soldOut,
        }))
      : commonSizes.map((size) => ({ size, color: "", stock: 0, soldOut: false })),
    components: product.components
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((component) => ({
        name: component.name,
        variants: component.variants.map((v) => ({
          size: v.size,
          color: v.color ?? "",
          stock: v.stock,
          soldOut: v.soldOut,
        })),
      })),
  };
}

export default function EditProductPage() {
  const router = useRouter();
  const params = useParams<{ sku: string }>();
  const routeSku = params.sku;

  const [product, setProduct] = useState<ApiProduct | null>(null);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentSku, setCurrentSku] = useState(routeSku);

  useEffect(() => {
    let cancelled = false;

    Promise.all([catalogService.getProduct(routeSku), catalogService.getCategories()])
      .then(([loadedProduct, loadedCategories]) => {
        if (cancelled) return;
        setProduct(loadedProduct);
        setCategories(loadedCategories);
        setCurrentSku(loadedProduct.sku);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "No se pudo cargar el producto."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routeSku, router]);

  if (loadError) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {loadError}
        </div>
        <Link
          href="/productos"
          className={cn(buttonVariants({ variant: "outline" }), "w-fit gap-1.5")}
        >
          <ArrowLeft className="size-4" />
          Volver a productos
        </Link>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  return (
    <ProductEditForm
      product={product}
      categories={categories}
      currentSku={currentSku}
      onProductChange={(next) => {
        setProduct(next);
        setCurrentSku(next.sku);
      }}
      onSkuRenamed={(sku) => router.replace(`/productos/${sku}`)}
    />
  );
}

function ProductEditForm({
  product,
  categories,
  currentSku,
  onProductChange,
  onSkuRenamed,
}: {
  product: ApiProduct;
  categories: ApiCategory[];
  currentSku: string;
  onProductChange: (product: ApiProduct) => void;
  onSkuRenamed: (sku: string) => void;
}) {
  const router = useRouter();
  const { confirm } = useConfirmDialog();
  const [isDeleting, setIsDeleting] = useState(false);

  const form = useForm<ProductEditFormValues>({
    resolver: zodResolver(productEditFormSchema),
    defaultValues: valuesFromProduct(product),
    mode: "onBlur",
  });

  const categoryId = useWatch({ control: form.control, name: "categoryId" });
  const isSet = categories.find((c) => c.id === categoryId)?.type === "SET";

  async function handleDelete() {
    const ok = await confirm({
      title: `¿Eliminar "${product.name}"?`,
      description: "Esta acción no se puede deshacer desde el admin.",
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;

    setIsDeleting(true);
    try {
      await catalogService.deleteProduct(currentSku);
      toast.success(`"${product.name}" se eliminó.`);
      router.push("/productos");
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "No se pudo eliminar el producto."
      );
      setIsDeleting(false);
    }
  }

  async function onSubmit(values: ProductEditFormValues) {
    if (isSet && values.components.length < 2) {
      toast.error("Un set necesita al menos 2 prendas.");
      return;
    }

    try {
      const updated = await catalogService.updateProduct(currentSku, {
        name: values.name,
        description: values.description,
        price: values.price,
        categoryId: values.categoryId,
        sku: values.sku || undefined,
        active: values.active,
        madeToOrder: values.madeToOrder,
        ...(isSet
          ? { components: values.components }
          : { color: values.color, variants: values.variants }),
      });

      onProductChange(updated);
      form.reset(valuesFromProduct(updated));
      toast.success("Producto actualizado.");

      if (updated.sku !== currentSku) {
        onSkuRenamed(updated.sku);
      }
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "No se pudo guardar los cambios."
      );
    }
  }

  const dirty = form.formState.isDirty;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit, () => toast.error("Revisa los datos marcados en rojo."))}>
        <ProductFormLayout
          title={product.name}
          subtitle={`SKU ${product.sku}`}
          actions={
            <Button
              type="button"
              variant="outline"
              className="size-9 gap-1.5 text-[13px] text-destructive hover:text-destructive md:h-8 md:w-auto md:px-3"
              disabled={isDeleting}
              onClick={handleDelete}
              aria-label="Eliminar producto"
              title="Eliminar producto"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{isDeleting ? "Eliminando…" : "Eliminar producto"}</span>
            </Button>
          }
          aside={
            <ProductPreviewAside coverUrl={product.images[0] ?? null} photoCount={product.images.length} isSet={isSet} />
          }
          footer={
            <ProductFormFooter
              photoCount={product.images.length}
              isSet={isSet}
              readyNote={dirty ? "Cambios sin guardar" : "Todo guardado"}
            >
              <Button
                type="button"
                variant="outline"
                className="h-9 md:h-8"
                disabled={!dirty}
                onClick={() => form.reset(valuesFromProduct(product))}
              >
                Descartar<span className="hidden sm:inline">cambios</span>
              </Button>
              <Button type="submit" className="h-9 md:h-8" disabled={form.formState.isSubmitting || !dirty}>
                {form.formState.isSubmitting ? (
                  "Guardando…"
                ) : (
                  <>
                    Guardar<span className="hidden sm:inline">cambios</span>
                  </>
                )}
              </Button>
            </ProductFormFooter>
          }
        >
          <BasicsSection mode="edit" categories={categories} isSet={isSet} />
          <SizesSection mode="edit" isSet={isSet} />

          <Panel
            title="3 · Fotos y video"
            subtitle="Cada cambio en fotos y video se guarda al momento. La primera foto es la portada."
          >
            <ExistingImagesManager
              sku={currentSku}
              images={product.images}
              onChange={(images) => onProductChange({ ...product, images })}
            />
            <div className="border-t border-border pt-3">
              <ExistingVideoManager
                sku={currentSku}
                videoUrl={product.videoUrl}
                onChange={(videoUrl) => onProductChange({ ...product, videoUrl })}
              />
            </div>
          </Panel>
        </ProductFormLayout>
      </form>
    </Form>
  );
}
