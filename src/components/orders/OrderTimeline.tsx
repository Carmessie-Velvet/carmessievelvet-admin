import { StatusChip } from "@/components/ui/status-chip";
import { TIMELINE_TAG_TONE, type TimelineEvent } from "@/lib/order-timeline";

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** La lista de «Todo lo que ha pasado» con una orden (ver `buildOrderTimeline`). */
export function OrderTimeline({ events }: { events: TimelineEvent[] }) {
  return (
    <ul className="flex flex-col">
      {events.map((e) => (
        <li key={e.key} className="flex items-start justify-between gap-3 border-t border-border py-3 first:border-t-0 first:pt-0">
          <div className="min-w-0">
            <StatusChip tone={TIMELINE_TAG_TONE[e.tag]} className="px-2 py-0 text-[11px]">
              {e.tag}
            </StatusChip>
            <p className="mt-1 text-sm font-bold">{e.title}</p>
            {e.sub && <p className="mt-0.5 text-xs break-words text-muted-foreground">{e.sub}</p>}
          </div>
          <time dateTime={e.at} className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
            {formatWhen(e.at)}
          </time>
        </li>
      ))}
    </ul>
  );
}
