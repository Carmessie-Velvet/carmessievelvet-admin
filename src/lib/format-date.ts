/** "3 dic, 09:17 p.m." — fecha y hora cortas, en español de México. */
export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "3 dic" — solo la fecha. */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

/** "Hace 2 horas", "Hace 3 días" — cuánto hace que pasó algo. */
export function timeAgo(iso: string, now: Date = new Date()): { label: string; days: number } {
  const minutes = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return { label: minutes <= 1 ? "Hace un momento" : `Hace ${minutes} minutos`, days: 0 };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { label: `Hace ${hours} ${hours === 1 ? "hora" : "horas"}`, days: 0 };
  const days = Math.round(hours / 24);
  return { label: `Hace ${days} ${days === 1 ? "día" : "días"}`, days };
}
