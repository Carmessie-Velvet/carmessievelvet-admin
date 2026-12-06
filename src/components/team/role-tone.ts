import type { ChipTone } from "@/components/ui/status-chip";
import type { UserRole } from "@/types/users";

/** El color de la etiqueta de cada rol. */
export const ROLE_TONE: Record<UserRole, ChipTone> = {
  SUPER_ADMIN: "plum",
  ADMIN: "blue",
  SALES: "green",
  SUPPORT: "amber",
  MARKETING: "neutral",
  USER: "neutral",
};
