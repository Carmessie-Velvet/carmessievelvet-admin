import type { ChipTone } from "@/components/ui/status-chip";
import type { ApiConversation, ConversationMode, MessageAuthor } from "@/types/assistant";

/**
 * "525512345678" → "+52 55 1234 5678". Solo da formato a los números de México
 * (lada 52 y 10 dígitos); cualquier otro se muestra con su "+" tal cual.
 */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("52")) {
    return `+52 ${digits.slice(2, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`;
  }
  return digits ? `+${digits}` : phone;
}

/** Cómo se llama la clienta en la lista: su nombre de WhatsApp, o su teléfono si no lo mandó. */
export function conversationTitle(conversation: Pick<ApiConversation, "contactName" | "phone">): string {
  return conversation.contactName?.trim() || formatPhone(conversation.phone);
}

export const MODE_LABEL: Record<ConversationMode, string> = {
  BOT: "Con el asistente",
  HUMAN: "Con una persona",
  CLOSED: "Cerrada",
};

export const MODE_TONE: Record<ConversationMode, ChipTone> = {
  BOT: "blue",
  HUMAN: "amber",
  CLOSED: "neutral",
};

export const AUTHOR_LABEL: Record<MessageAuthor, string> = {
  CUSTOMER: "Clienta",
  BOT: "Asistente",
  HUMAN: "Equipo",
};

/**
 * Por qué pasó a una persona. Los motivos que pone el sistema son códigos
 * fijos; el resto (el asistente escribe el suyo) se muestra como vino.
 */
const HANDOFF_REASON_LABEL: Record<string, string> = {
  non_text_message: "Mandó una imagen, un audio u otro archivo que el asistente no puede leer",
  reply_cap_reached: "Se llegó al tope de respuestas automáticas",
  assistant_error: "El asistente no pudo responder",
  human_reply: "Una persona del equipo tomó la conversación",
};

export function handoffReasonLabel(reason: string | null): string | null {
  if (!reason) return null;
  return HANDOFF_REASON_LABEL[reason] ?? reason;
}

const MESSAGE_TYPE_LABEL: Record<string, string> = {
  image: "una imagen",
  audio: "un audio",
  video: "un video",
  document: "un documento",
  sticker: "un sticker",
  location: "una ubicación",
  contacts: "un contacto",
};

/** Lo que se muestra en lugar del texto cuando el mensaje no es de texto. */
export function nonTextLabel(type: string): string {
  return `La clienta envió ${MESSAGE_TYPE_LABEL[type] ?? "un mensaje que no es de texto"}. Esta pantalla solo muestra texto: revisa el chat en WhatsApp.`;
}

/** Una foto que mandó el asistente o el equipo: la API solo guarda el pie (nombre y precio), no la imagen. */
export function sentImageLabel(caption: string | null): string {
  return caption ? `Foto enviada: ${caption}` : "Foto enviada";
}

/** Lo que se ve en la lista como vista previa del último mensaje. */
export function previewText(conversation: ApiConversation): string {
  const last = conversation.lastMessage;
  if (!last) return "Sin mensajes";
  const text = last.preview ?? (last.type === "text" ? "" : `[${MESSAGE_TYPE_LABEL[last.type] ?? "archivo"}]`);
  return last.author === "CUSTOMER" ? text : `${AUTHOR_LABEL[last.author]}: ${text}`;
}

/** La API devuelve inglés; esto lo pasa a algo que una persona del equipo entienda al fallar un envío. */
export function replyErrorMessage(status: number | undefined, fallback: string): string {
  if (status === 409) {
    return "Ya pasaron más de 24 horas desde el último mensaje de la clienta y WhatsApp no deja escribirle libremente. Cuando ella vuelva a escribir podrás contestarle.";
  }
  if (status === 503) return "WhatsApp no respondió. Intenta de nuevo en un momento.";
  return fallback;
}
