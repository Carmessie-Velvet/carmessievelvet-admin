import { apiFetch } from "@/lib/api-client";
import type {
  ApiCategory,
  ApiProduct,
  ApiTag,
  CreateApiCategoryPayload,
  CreateApiProductPayload,
  PaginatedResult,
  UpdateApiCategoryPayload,
  UpdateApiProductPayload,
} from "@/types/catalog";

export interface SetSoldOutPayload {
  soldOut: boolean;
  size?: string;
  color?: string;
  componentId?: string;
}

export type ProductStatusFilter = "active" | "inactive" | "all";

/**
 * The real product catalog. `getProducts`/`getCategories` back the read-only
 * list at `/productos`; `createProduct`/`uploadProductImages` back the
 * "Nuevo producto" form; `getProduct`/`updateProduct`/`reorderProductImages`/
 * `deleteProductImage` back the edit form. Single-product routes are keyed
 * by `sku`, not `id` — the API switched to SKU as the URL identifier.
 */
export interface CatalogService {
  /** Default `"active"` (lo mismo que hace la API sola); `"all"` junta activos e inactivos. */
  getProducts(status?: ProductStatusFilter): Promise<ApiProduct[]>;
  getProduct(sku: string): Promise<ApiProduct>;
  getCategories(): Promise<ApiCategory[]>;
  createCategory(payload: CreateApiCategoryPayload): Promise<ApiCategory>;
  updateCategory(id: string, payload: UpdateApiCategoryPayload): Promise<ApiCategory>;
  deleteCategory(id: string): Promise<boolean>;
  createProduct(payload: CreateApiProductPayload): Promise<ApiProduct>;
  updateProduct(
    sku: string,
    payload: UpdateApiProductPayload
  ): Promise<ApiProduct>;
  uploadProductImages(sku: string, files: File[]): Promise<string[]>;
  reorderProductImages(sku: string, images: string[]): Promise<string[]>;
  deleteProductImage(sku: string, url: string): Promise<string[]>;
  uploadProductVideo(sku: string, file: File): Promise<string | null>;
  deleteProductVideo(sku: string): Promise<string | null>;
  deleteProduct(sku: string): Promise<boolean>;
  /**
   * Marca una talla (o la de una prenda de un set) como agotada, o la vuelve a
   * habilitar, sin tocar el resto del producto — `PATCH /products/:sku/sold-out`.
   * `size` sin `color` aplica a todos los colores de esa talla; sin `size`,
   * a todas las variantes (o a las de `componentId`).
   */
  setSoldOut(sku: string, payload: SetSoldOutPayload): Promise<void>;
  getTags(): Promise<ApiTag[]>;
  createTag(name: string): Promise<ApiTag>;
  updateTag(id: string, name: string): Promise<ApiTag>;
  deleteTag(id: string): Promise<boolean>;
}

export class RestCatalogService implements CatalogService {
  async getProducts(status: ProductStatusFilter = "active"): Promise<ApiProduct[]> {
    // Admin's catalog is small for now; one page of the API's max page
    // size (100) covers it without needing pagination UI yet.
    // `GET /products` only returns active products unless `active=false` is
    // sent explicitly, and has no "both" value — so "all" is two calls.
    const fetchByActive = async (active: boolean) => {
      const result = await apiFetch<PaginatedResult<ApiProduct>>(
        `/v1/products?limit=100&active=${active}`
      );
      return result.items;
    };

    if (status === "active") return fetchByActive(true);
    if (status === "inactive") return fetchByActive(false);
    const [active, inactive] = await Promise.all([fetchByActive(true), fetchByActive(false)]);
    return [...active, ...inactive];
  }

  async getProduct(sku: string): Promise<ApiProduct> {
    return apiFetch<ApiProduct>(`/v1/products/${sku}`);
  }

  async getCategories(): Promise<ApiCategory[]> {
    return apiFetch<ApiCategory[]>("/v1/categories");
  }

  async createCategory(payload: CreateApiCategoryPayload): Promise<ApiCategory> {
    return apiFetch<ApiCategory>("/v1/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateCategory(
    id: string,
    payload: UpdateApiCategoryPayload
  ): Promise<ApiCategory> {
    return apiFetch<ApiCategory>(`/v1/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async deleteCategory(id: string): Promise<boolean> {
    return apiFetch<boolean>(`/v1/categories/${id}`, { method: "DELETE" });
  }

  async createProduct(payload: CreateApiProductPayload): Promise<ApiProduct> {
    return apiFetch<ApiProduct>("/v1/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateProduct(
    sku: string,
    payload: UpdateApiProductPayload
  ): Promise<ApiProduct> {
    return apiFetch<ApiProduct>(`/v1/products/${sku}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async uploadProductImages(sku: string, files: File[]): Promise<string[]> {
    const formData = new FormData();
    for (const file of files) formData.append("files", file);

    const result = await apiFetch<{ productId: string; images: string[] }>(
      `/v1/products/${sku}/images`,
      { method: "POST", body: formData }
    );
    return result.images;
  }

  async reorderProductImages(sku: string, images: string[]): Promise<string[]> {
    const result = await apiFetch<{ productId: string; images: string[] }>(
      `/v1/products/${sku}/images`,
      { method: "PATCH", body: JSON.stringify({ images }) }
    );
    return result.images;
  }

  async deleteProductImage(sku: string, url: string): Promise<string[]> {
    const result = await apiFetch<{ productId: string; images: string[] }>(
      `/v1/products/${sku}/images?url=${encodeURIComponent(url)}`,
      { method: "DELETE" }
    );
    return result.images;
  }

  async uploadProductVideo(sku: string, file: File): Promise<string | null> {
    const formData = new FormData();
    formData.append("file", file);

    const result = await apiFetch<{ productId: string; videoUrl: string | null }>(
      `/v1/products/${sku}/video`,
      { method: "POST", body: formData }
    );
    return result.videoUrl;
  }

  async deleteProductVideo(sku: string): Promise<string | null> {
    const result = await apiFetch<{ productId: string; videoUrl: string | null }>(
      `/v1/products/${sku}/video`,
      { method: "DELETE" }
    );
    return result.videoUrl;
  }

  async deleteProduct(sku: string): Promise<boolean> {
    return apiFetch<boolean>(`/v1/products/${sku}`, { method: "DELETE" });
  }

  async setSoldOut(sku: string, payload: SetSoldOutPayload): Promise<void> {
    await apiFetch(`/v1/products/${sku}/sold-out`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async getTags(): Promise<ApiTag[]> {
    return apiFetch<ApiTag[]>("/v1/tags");
  }

  async createTag(name: string): Promise<ApiTag> {
    return apiFetch<ApiTag>("/v1/tags", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
  }

  async updateTag(id: string, name: string): Promise<ApiTag> {
    return apiFetch<ApiTag>(`/v1/tags/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
  }

  async deleteTag(id: string): Promise<boolean> {
    return apiFetch<boolean>(`/v1/tags/${id}`, { method: "DELETE" });
  }
}

export const catalogService: CatalogService = new RestCatalogService();
