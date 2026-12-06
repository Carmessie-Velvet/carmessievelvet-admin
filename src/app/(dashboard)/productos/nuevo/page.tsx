"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { ApiCategory } from "@/types/catalog";
import { catalogService } from "@/services/catalog-service";
import { ApiError } from "@/lib/api-client";
import { defaultProductFormValues, productFormSchema, type ProductFormValues } from "@/lib/product-schema";
import { useObjectUrls } from "@/hooks/use-object-urls";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Panel } from "@/components/today/panels";
import { ImageUploader } from "@/components/products/ImageUploader";
import { VideoUploader } from "@/components/products/VideoUploader";
import { BasicsSection, SizesSection } from "@/components/products/ProductFormFields";
import { ProductPreviewAside } from "@/components/products/ProductPreviewAside";
import { ProductFormFooter, ProductFormLayout } from "@/components/products/ProductFormLayout";

export default function NewProductPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<ApiCategory[]>([]);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: defaultProductFormValues,
    mode: "onBlur",
  });

  useEffect(() => {
    catalogService
      .getCategories()
      .then((loaded) => {
        setCategories(loaded);
        // Arranca en la primera prenda suelta: es lo más común y ahorra un toque.
        if (!form.getValues("categoryId")) {
          const first = loaded.find((c) => c.type === "SIMPLE") ?? loaded[0];
          if (first) form.setValue("categoryId", first.id);
        }
      })
      .catch(() => {
        toast.error("No se pudieron cargar las categorías.");
      });
  }, [form]);

  const categoryId = useWatch({ control: form.control, name: "categoryId" });
  const images = useWatch({ control: form.control, name: "images" });
  const isSet = categories.find((c) => c.id === categoryId)?.type === "SET";

  // Solo la portada: es lo único que necesita la vista previa de la derecha.
  const coverFiles = useMemo(() => images.slice(0, 1), [images]);
  const [coverUrl] = useObjectUrls(coverFiles);

  async function onSubmit(values: ProductFormValues) {
    if (isSet && values.components.length < 2) {
      toast.error("Un set necesita al menos 2 prendas.");
      return;
    }

    try {
      const created = await catalogService.createProduct({
        name: values.name,
        description: values.description,
        price: values.price,
        categoryId: values.categoryId,
        sku: values.sku || undefined,
        madeToOrder: values.madeToOrder,
        ...(isSet
          ? { components: values.components }
          : { color: values.color || undefined, variants: values.variants }),
      });

      if (values.images.length > 0) {
        await catalogService.uploadProductImages(created.sku, values.images);
      }
      if (values.video) {
        await catalogService.uploadProductVideo(created.sku, values.video);
      }

      toast.success(`"${created.name}" se creó correctamente.`);
      router.push("/productos");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "No se pudo crear el producto.");
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit, () => toast.error("Revisa los datos marcados en rojo."))}>
        <ProductFormLayout
          title="Nuevo producto"
          subtitle={
            <>
              <span className="lg:hidden">Lo que falta se avisa abajo.</span>
              <span className="hidden lg:inline">Lo que falta se marca a la derecha.</span>
            </>
          }
          aside={<ProductPreviewAside coverUrl={coverUrl ?? null} photoCount={images.length} isSet={isSet} />}
          footer={
            <ProductFormFooter photoCount={images.length} isSet={isSet}>
              <Button
                type="button"
                variant="outline"
                className="hidden h-9 sm:inline-flex md:h-8"
                onClick={() => router.push("/productos")}
              >
                Cancelar
              </Button>
              <Button type="submit" className="h-9 md:h-8" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Guardando…" : "Crear producto"}
              </Button>
            </ProductFormFooter>
          }
        >
          <BasicsSection mode="new" categories={categories} isSet={isSet} />
          <SizesSection mode="new" isSet={isSet} />

          <Panel title="3 · Fotos" subtitle="Verticales (2:3). La primera es la portada. Se suben al crear.">
            <FormField
              control={form.control}
              name="images"
              render={({ field }) => (
                <FormItem className="gap-1.5">
                  <ImageUploader value={field.value} onChange={field.onChange} />
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="border-t border-border pt-3">
              <FormField
                control={form.control}
                name="video"
                render={({ field }) => (
                  <FormItem className="gap-1.5">
                    <VideoUploader value={field.value} onChange={field.onChange} />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </Panel>
        </ProductFormLayout>
      </form>
    </Form>
  );
}
