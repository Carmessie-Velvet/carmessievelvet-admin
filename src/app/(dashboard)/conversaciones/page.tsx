"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, MessageCircle, Search } from "lucide-react";
import { assistantService } from "@/services/assistant-service";
import { usePanelCounts } from "@/context/panel-counts-context";
import { conversationTitle, MODE_LABEL, MODE_TONE, previewText } from "@/lib/conversation-view";
import { timeAgo } from "@/lib/format-date";
import { PageHeader } from "@/components/layout/PageHeader";
import { TabPills } from "@/components/layout/TabPills";
import { StatusChip } from "@/components/ui/status-chip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ApiConversation, ConversationListParams } from "@/types/assistant";
import type { PaginatedResult } from "@/types/catalog";
import { cn } from "@/lib/utils";

type Tab = "attention" | "bot" | "all";

const PAGE_SIZE = 20;
const REFRESH_MS = 30_000;

const TAB_PARAMS: Record<Tab, ConversationListParams> = {
  attention: { needsAttention: true },
  bot: { mode: "BOT" },
  all: {},
};

/**
 * Conversaciones de WhatsApp (el asistente y el equipo). «Por atender» son las
 * que pasaron a una persona y la clienta escribió al final: la cola de hoy.
 * Se refresca sola cada 30 segundos. Abrir una lleva al hilo, donde se contesta.
 */
export default function ConversationsPage() {
  const { pendingChats } = usePanelCounts();
  const [tab, setTab] = useState<Tab>("attention");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResult<ApiConversation> | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Espera a que dejen de escribir antes de pedir: una llamada por tecla no tiene sentido.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await assistantService.getConversations({
          ...TAB_PARAMS[tab],
          search: query,
          page,
          limit: PAGE_SIZE,
        });
        if (cancelled) return;
        setResult(data);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "No se pudieron cargar las conversaciones");
      }
    }

    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [tab, query, page]);

  function changeTab(next: Tab) {
    setTab(next);
    setPage(1);
    setResult(null);
  }

  const items = result?.items ?? [];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title="Conversaciones"
        subtitle="Lo que las clientas escriben por WhatsApp: el asistente contesta y, cuando no puede, te toca a ti."
      />

      <TabPills
        value={tab}
        onChange={changeTab}
        tabs={[
          { key: "attention", label: "Por atender", count: pendingChats },
          { key: "bot", label: "Con el asistente" },
          { key: "all", label: "Todas" },
        ]}
      />

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre o teléfono"
          aria-label="Buscar conversación"
          className="h-10 pl-9"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {!result && !error && <p className="py-10 text-center text-sm text-muted-foreground">Cargando…</p>}

      {result && items.length === 0 && (
        <Card className="items-center gap-2 p-8 text-center">
          <MessageCircle className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-bold">
            {tab === "attention" && !query ? "No hay nadie esperando respuesta" : "No hay conversaciones con ese filtro"}
          </p>
          <p className="text-[13px] text-muted-foreground">
            {tab === "attention" && !query
              ? "Cuando el asistente pase una conversación a una persona, aparece aquí."
              : "Prueba con otra búsqueda o revisa «Todas»."}
          </p>
        </Card>
      )}

      {items.length > 0 && (
        <ul className="flex flex-col overflow-hidden rounded-2xl border border-line bg-card">
          {items.map((conversation) => (
            <li key={conversation.id} className="border-b border-line last:border-b-0">
              <Link
                href={`/conversaciones/${conversation.id}`}
                className="flex items-start gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
              >
                <span
                  aria-hidden="true"
                  className={cn("mt-2 size-2.5 shrink-0 rounded-full", conversation.needsAttention ? "bg-[#c4332a]" : "bg-transparent")}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn("truncate", conversation.needsAttention ? "font-black" : "font-bold")}>
                      {conversationTitle(conversation)}
                    </span>
                    <StatusChip tone={MODE_TONE[conversation.mode]} className="px-2 py-0.5 text-xs">
                      {MODE_LABEL[conversation.mode]}
                    </StatusChip>
                  </span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{previewText(conversation)}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {conversation.lastMessageAt ? timeAgo(conversation.lastMessageAt).label : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {result && result.totalPages > 1 && (
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="size-4" aria-hidden="true" /> Anteriores
          </Button>
          <span className="text-[13px] text-muted-foreground">
            Página {result.page} de {result.totalPages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= result.totalPages} onClick={() => setPage((p) => p + 1)}>
            Siguientes <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
