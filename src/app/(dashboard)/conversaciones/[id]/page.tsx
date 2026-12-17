"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Bot, Clock, Loader2, Send } from "lucide-react";
import { assistantService } from "@/services/assistant-service";
import { ApiError } from "@/lib/api-client";
import { usePanelCounts } from "@/context/panel-counts-context";
import {
  AUTHOR_LABEL,
  conversationTitle,
  formatPhone,
  handoffReasonLabel,
  MODE_LABEL,
  MODE_TONE,
  nonTextLabel,
  sentImageLabel,
  replyErrorMessage,
} from "@/lib/conversation-view";
import { formatWhen } from "@/lib/format-date";
import { CustomerOrdersCard } from "@/components/conversations/CustomerOrdersCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusChip } from "@/components/ui/status-chip";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import type { ApiConversationDetail, ApiConversationMessage } from "@/types/assistant";
import { cn } from "@/lib/utils";

const REFRESH_MS = 15_000;
const MAX_REPLY = 4000;

/**
 * El hilo de una conversación de WhatsApp. Escribir aquí manda el mensaje por
 * WhatsApp y se queda con la conversación (el asistente deja de contestar);
 * «Devolver al asistente» lo hace volver a contestar. WhatsApp solo deja
 * mandar texto libre durante 24 horas después del último mensaje de la
 * clienta: pasado ese plazo el cuadro se bloquea.
 */
export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const { confirm } = useConfirmDialog();
  const { refresh: refreshCounts } = usePanelCounts();

  const [conversation, setConversation] = useState<ApiConversationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [returning, setReturning] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const data = await assistantService.getConversation(id);
      setConversation(data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? "Esa conversación no existe." : err instanceof Error ? err.message : "No se pudo cargar la conversación");
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primera carga del hilo; después se refresca cada 15 s
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  // Baja al último mensaje al abrir y cuando llega uno nuevo, no en cada refresco.
  useEffect(() => {
    const count = conversation?.messages.length ?? 0;
    if (count !== lastCount.current) {
      lastCount.current = count;
      endRef.current?.scrollIntoView({ block: "end" });
      stickToBottom.current = true;
    }
  }, [conversation]);

  // En el teléfono el hilo tiene su propio scroll y su alto cambia (cargan los
  // pedidos, se abre la lista, crece la respuesta): si estaba abajo, sigue abajo.
  const loaded = conversation !== null;
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const observer = new ResizeObserver(() => {
      if (stickToBottom.current) scroller.scrollTop = scroller.scrollHeight;
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [loaded]);

  async function handleSend() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await assistantService.reply(id, body);
      setText("");
      await load();
      refreshCounts();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined;
      toast.error(replyErrorMessage(status, err instanceof Error ? err.message : "No se pudo enviar el mensaje"));
      // Si fue la ventana, el estado en pantalla ya está viejo: se actualiza.
      if (status === 409) await load();
    } finally {
      setSending(false);
    }
  }

  async function handleReturnToBot() {
    const ok = await confirm({
      title: "¿Devolver la conversación al asistente?",
      description: "A partir del siguiente mensaje de la clienta, el asistente vuelve a contestar. Si necesitas seguir tú, escribe en el cuadro de abajo.",
      confirmLabel: "Devolver",
    });
    if (!ok) return;
    setReturning(true);
    try {
      await assistantService.returnToBot(id);
      toast.success("El asistente volvió a contestar esta conversación.");
      await load();
      refreshCounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo devolver la conversación");
    } finally {
      setReturning(false);
    }
  }

  if (error && !conversation) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <BackLink />
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      </div>
    );
  }
  if (!conversation) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Cargando…</p>;
  }

  const reason = handoffReasonLabel(conversation.handoffReason);
  const closesAt = conversation.windowClosesAt ? formatWhen(conversation.windowClosesAt) : null;

  const returnIcon = returning ? (
    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
  ) : (
    <Bot className="size-4" aria-hidden="true" />
  );
  const modeChip = (
    <StatusChip tone={MODE_TONE[conversation.mode]} className="px-2 py-0.5 text-xs">
      {MODE_LABEL[conversation.mode]}
    </StatusChip>
  );

  return (
    // En el teléfono la pantalla ocupa justo el hueco entre las dos barras y solo
    // se desplaza el hilo: los pedidos quedan siempre a la vista.
    <div className="mx-auto flex max-w-3xl flex-col gap-4 max-md:-mt-4 max-md:-mb-28 max-md:h-[calc(100dvh-var(--mobile-header-h))] max-md:gap-2 max-md:pt-2 max-md:pb-[calc(var(--mobile-tabbar-h)+0.5rem)]">
      <header className="flex shrink-0 items-center gap-1 md:hidden">
        <Link
          href="/conversaciones"
          aria-label="Volver a Conversaciones"
          className="-ml-3 flex size-11 shrink-0 items-center justify-center rounded-xl text-primary outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg leading-tight font-black tracking-[-0.02em]">{conversationTitle(conversation)}</h1>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            {/* Sin nombre, el título ya es el número: no se repite. */}
            {conversationTitle(conversation) !== formatPhone(conversation.phone) && (
              <span className="truncate">{formatPhone(conversation.phone)}</span>
            )}
            {modeChip}
          </p>
        </div>
        {conversation.mode !== "BOT" && (
          <Button variant="outline" onClick={handleReturnToBot} disabled={returning} aria-label="Devolver al asistente">
            {returnIcon}
            Devolver
          </Button>
        )}
      </header>

      <div className="max-md:hidden">
        <BackLink />
      </div>
      <PageHeader
        className="max-md:hidden"
        title={conversationTitle(conversation)}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>{formatPhone(conversation.phone)}</span>
            {modeChip}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {conversation.mode !== "BOT" && (
              <Button variant="outline" onClick={handleReturnToBot} disabled={returning}>
                {returnIcon}
                Devolver al asistente
              </Button>
            )}
          </div>
        }
      />

      {reason && conversation.mode === "HUMAN" && (
        <p className="shrink-0 rounded-xl bg-chip-amber px-4 py-3 text-[13px] text-chip-amber-fg max-md:px-3 max-md:py-2 max-md:text-xs">
          <span className="font-bold">Pasó a una persona:</span> {reason}.
        </p>
      )}

      {/* Los apartados y pedidos de esta clienta, a la vista sin salir del chat (los abiertos primero). */}
      <CustomerOrdersCard phone={conversation.phone} />

      <Card
        ref={scrollerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="gap-3 p-4 max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto max-md:overscroll-contain max-md:p-3"
      >
        {conversation.hasMore && (
          <p className="text-center text-xs text-muted-foreground">Hay mensajes anteriores que no se muestran aquí.</p>
        )}
        <ol className="flex flex-col gap-2.5" aria-label="Mensajes">
          {conversation.messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
        </ol>
        <div ref={endRef} />
      </Card>

      {conversation.windowOpen ? (
        // Teléfono: cuadro y botón en un renglón, como en WhatsApp; escritorio: el cuadro a todo lo ancho.
        <div className="grid shrink-0 grid-cols-[1fr_auto] items-end gap-2 max-md:gap-y-1">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter solo salta de línea; Ctrl/Cmd + Enter envía.
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void handleSend();
              }
            }}
            maxLength={MAX_REPLY}
            placeholder="Escribe tu respuesta…"
            aria-label="Respuesta"
            className="col-start-1 row-start-1 max-h-32 min-h-11 bg-card md:col-span-2 md:max-h-none md:min-h-24"
          />
          <span className="col-span-2 row-start-2 flex items-center gap-1.5 self-center text-[11px] text-muted-foreground md:col-span-1 md:col-start-1 md:text-xs">
            <Clock className="size-3.5 shrink-0" aria-hidden="true" />
            Tienes hasta {closesAt} para responderle. Al enviar, el asistente deja de contestar esta conversación.
          </span>
          <Button
            onClick={handleSend}
            disabled={sending || !text.trim()}
            className="col-start-2 row-start-1 max-md:size-11 md:row-start-2"
          >
            {sending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
            <span className="max-md:sr-only">Enviar</span>
          </Button>
        </div>
      ) : (
        <p className="flex shrink-0 items-start gap-2 rounded-xl border border-line bg-card p-4 text-[13px] text-muted-foreground max-md:p-3 max-md:text-xs">
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Ya pasaron más de 24 horas desde su último mensaje, y pasado ese tiempo WhatsApp no deja escribirle libremente. Cuando ella vuelva a escribir, podrás contestarle aquí.
          </span>
        </p>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/conversaciones"
      className="inline-flex w-fit items-center gap-1.5 text-sm font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ArrowLeft className="size-4" aria-hidden="true" /> Conversaciones
    </Link>
  );
}

function MessageBubble({ message }: { message: ApiConversationMessage }) {
  const mine = message.direction === "OUT";
  return (
    <li className={cn("flex flex-col gap-0.5", mine ? "items-end" : "items-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px] leading-relaxed whitespace-pre-wrap break-words",
          message.author === "CUSTOMER" && "rounded-bl-md bg-muted",
          message.author === "BOT" && "rounded-br-md bg-chip-blue text-chip-blue-fg",
          message.author === "HUMAN" && "rounded-br-md bg-primary text-primary-foreground"
        )}
      >
        {message.type === "text" ? (
          message.body
        ) : (
          <span className="italic">
            {message.author !== "CUSTOMER" && message.type === "image"
              ? sentImageLabel(message.body)
              : nonTextLabel(message.type)}
          </span>
        )}
      </div>
      <span className="px-1 text-[11px] text-muted-foreground">
        {AUTHOR_LABEL[message.author]} · {formatWhen(message.createdAt)}
      </span>
    </li>
  );
}
