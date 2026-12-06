"use client";

import { X } from "lucide-react";
import { StatusChip } from "@/components/ui/status-chip";
import { USER_ROLE_LABEL, type UserRole } from "@/types/users";
import { ROLE_TONE } from "@/components/team/role-tone";
import { cn } from "@/lib/utils";

/** La etiqueta de un rol; con `onRemove`, una «×» para quitárselo a quien lo tiene. */
export function RoleChip({
  role,
  owner,
  onRemove,
  disabled,
}: {
  role: UserRole;
  /** Nombre de quien tiene el rol — para el texto del botón de quitar. */
  owner?: string;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  return (
    <StatusChip tone={ROLE_TONE[role]} className={cn("gap-1 px-2.5 py-0.5 text-xs", role === "USER" && "border border-line bg-transparent text-muted-foreground")}>
      {USER_ROLE_LABEL[role]}
      {onRemove && (
        <button
          type="button"
          aria-label={`Quitar el rol ${USER_ROLE_LABEL[role]}${owner ? ` a ${owner}` : ""}`}
          title="Quitar este rol"
          disabled={disabled}
          onClick={onRemove}
          className="-mr-1 flex size-5 items-center justify-center rounded-full hover:bg-foreground/10 disabled:pointer-events-none disabled:opacity-50"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      )}
    </StatusChip>
  );
}
