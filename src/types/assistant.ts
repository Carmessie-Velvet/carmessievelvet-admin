/** Modo de una conversación de WhatsApp: quién contesta. */
export type ConversationMode = "BOT" | "HUMAN" | "CLOSED";

export type MessageAuthor = "CUSTOMER" | "BOT" | "HUMAN";

export interface ApiLastMessage {
  author: MessageAuthor;
  type: string;
  /** Primeros caracteres del texto; `null` si no es un mensaje de texto. */
  preview: string | null;
  createdAt: string;
}

export interface ApiConversation {
  id: string;
  /** Solo dígitos con lada de país, p. ej. `525512345678`. */
  phone: string;
  /** El nombre del perfil de WhatsApp, si lo mandó. */
  contactName: string | null;
  mode: ConversationMode;
  handoffReason: string | null;
  lastInboundAt: string | null;
  lastMessageAt: string | null;
  /** ¿Todavía se puede escribirle con texto libre? (24 horas desde su último mensaje). */
  windowOpen: boolean;
  windowClosesAt: string | null;
  /** Pasó a una persona y la clienta escribió al final. */
  needsAttention: boolean;
  lastMessage: ApiLastMessage | null;
}

export interface ApiConversationMessage {
  id: string;
  direction: "IN" | "OUT";
  author: MessageAuthor;
  type: string;
  body: string | null;
  /** La persona del equipo que lo escribió, si fue una respuesta desde el panel. */
  sentById: string | null;
  createdAt: string;
}

export interface ApiConversationDetail extends ApiConversation {
  /** Del más antiguo al más nuevo. */
  messages: ApiConversationMessage[];
  /** Hay mensajes más viejos que los que se devuelven. */
  hasMore: boolean;
}

export interface ApiInboxSummary {
  needsAttention: number;
  human: number;
}

export interface ConversationListParams {
  page?: number;
  limit?: number;
  mode?: ConversationMode;
  needsAttention?: boolean;
  search?: string;
}
