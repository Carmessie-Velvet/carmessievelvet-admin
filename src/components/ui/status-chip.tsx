import { cn } from "@/lib/utils";

export type ChipTone = "amber" | "red" | "green" | "blue" | "plum" | "neutral";

const TONES: Record<ChipTone, string> = {
  amber: "bg-chip-amber text-chip-amber-fg",
  red: "bg-chip-red text-chip-red-fg",
  green: "bg-chip-green text-chip-green-fg",
  blue: "bg-chip-blue text-chip-blue-fg",
  plum: "bg-chip-plum text-chip-plum-fg",
  neutral: "bg-chip-neutral text-chip-neutral-fg",
};

/** Etiqueta de estado redondeada con los colores del diseño nuevo (ámbar, rojo, verde, azul, ciruela o neutro). */
export function StatusChip({
  tone = "neutral",
  className,
  children,
}: {
  tone?: ChipTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-[13px] font-bold whitespace-nowrap",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
