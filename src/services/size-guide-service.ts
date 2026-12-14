import { apiFetch } from "@/lib/api-client";
import type { ApiSizeGuide, UpdateSizeGuidePayload } from "@/types/size-guide";

export interface SizeGuideService {
  getSizeGuide(): Promise<ApiSizeGuide>;
  /** `PUT /v1/size-guide` — la API valida todo antes de escribir y responde con la guía ya guardada. */
  updateSizeGuide(payload: UpdateSizeGuidePayload): Promise<ApiSizeGuide>;
}

export class RestSizeGuideService implements SizeGuideService {
  async getSizeGuide(): Promise<ApiSizeGuide> {
    return apiFetch<ApiSizeGuide>("/v1/size-guide");
  }

  async updateSizeGuide(payload: UpdateSizeGuidePayload): Promise<ApiSizeGuide> {
    return apiFetch<ApiSizeGuide>("/v1/size-guide", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }
}

export const sizeGuideService: SizeGuideService = new RestSizeGuideService();
