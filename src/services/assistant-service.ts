import { apiFetch } from "@/lib/api-client";
import type { PaginatedResult } from "@/types/catalog";
import type {
  ApiConversation,
  ApiConversationDetail,
  ApiConversationMessage,
  ApiInboxSummary,
  ConversationListParams,
} from "@/types/assistant";

export interface AssistantService {
  getConversations(params?: ConversationListParams): Promise<PaginatedResult<ApiConversation>>;
  /** Los contadores del menú: cuántas conversaciones espera una persona. */
  getSummary(): Promise<ApiInboxSummary>;
  getConversation(id: string): Promise<ApiConversationDetail>;
  /**
   * Contesta por WhatsApp y se queda con la conversación (el asistente deja de
   * contestar). La API responde 409 si ya pasaron 24 horas desde el último
   * mensaje de la clienta: pasado ese plazo WhatsApp solo deja mandar plantillas.
   */
  reply(id: string, text: string): Promise<ApiConversationMessage>;
  /** Le devuelve la conversación al asistente. */
  returnToBot(id: string): Promise<ApiConversation>;
}

export class RestAssistantService implements AssistantService {
  getConversations(params: ConversationListParams = {}) {
    const query = new URLSearchParams();
    if (params.page) query.set("page", String(params.page));
    if (params.limit) query.set("limit", String(params.limit));
    if (params.mode) query.set("mode", params.mode);
    if (params.needsAttention) query.set("needsAttention", "true");
    if (params.search?.trim()) query.set("search", params.search.trim());
    const qs = query.toString();
    return apiFetch<PaginatedResult<ApiConversation>>(
      `/v1/assistant/conversations${qs ? `?${qs}` : ""}`
    );
  }

  getSummary() {
    return apiFetch<ApiInboxSummary>("/v1/assistant/conversations/summary");
  }

  getConversation(id: string) {
    return apiFetch<ApiConversationDetail>(`/v1/assistant/conversations/${id}`);
  }

  reply(id: string, text: string) {
    return apiFetch<ApiConversationMessage>(`/v1/assistant/conversations/${id}/reply`, {
      method: "POST",
      body: JSON.stringify({ text }),
    });
  }

  returnToBot(id: string) {
    return apiFetch<ApiConversation>(`/v1/assistant/conversations/${id}/return-to-bot`, {
      method: "POST",
    });
  }
}

export const assistantService: AssistantService = new RestAssistantService();
