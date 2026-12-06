"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusChip } from "@/components/ui/status-chip";
import { MATRIX_ROLES, ROLE_CARDS, ROLE_MATRIX, type MatrixCell } from "@/lib/role-access";
import { USER_ROLE_LABEL } from "@/types/users";
import { ROLE_TONE } from "@/components/team/role-tone";

function Cell({ value }: { value: MatrixCell }) {
  if (value === true) return <span className="inline-block min-w-9 rounded-full bg-chip-green px-2 py-0.5 text-xs font-black text-chip-green-fg">Sí</span>;
  if (value === false) return <span className="text-muted-foreground">—</span>;
  return <span className="inline-block rounded-full bg-chip-amber px-2 py-0.5 text-xs font-bold whitespace-nowrap text-chip-amber-fg">{value}</span>;
}

/**
 * «Quién ve qué»: por cada rol, a qué pantalla entra y qué menú ve, y una tabla
 * con lo que puede hacer. Sirve para decidir qué rol darle a cada persona.
 */
export function RolesMatrixDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-3xl gap-3 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Quién ve qué</DialogTitle>
          <DialogDescription>Cada persona entra directo a lo suyo y el menú solo muestra lo que puede usar.</DialogDescription>
        </DialogHeader>

        <ul className="grid gap-2 sm:grid-cols-2">
          {ROLE_CARDS.map((card) => (
            <li key={card.role} className="flex flex-col gap-1.5 rounded-xl border border-line px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <StatusChip tone={ROLE_TONE[card.role]} className="px-2.5 py-0.5 text-xs">
                  {USER_ROLE_LABEL[card.role]}
                </StatusChip>
                <span className="text-xs text-muted-foreground">
                  Entra a <b className="text-foreground">{card.home}</b>
                </span>
              </div>
              <p className="flex flex-wrap gap-1">
                {card.menu.map((item) => (
                  <span key={item} className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-bold">
                    {item}
                  </span>
                ))}
              </p>
              <p className="text-xs leading-snug text-muted-foreground">{card.note}</p>
            </li>
          ))}
        </ul>

        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[34rem] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1.5 pr-3 font-bold">Qué puede hacer</th>
                {MATRIX_ROLES.map((col) => (
                  <th key={col.role} className="px-1.5 py-1.5 text-center font-bold">
                    {col.short}
                  </th>
                ))}
              </tr>
            </thead>
            {ROLE_MATRIX.map((group) => (
              <tbody key={group.title}>
                <tr>
                  <th colSpan={MATRIX_ROLES.length + 1} className="bg-muted px-2 py-1 text-left text-[11px] font-black tracking-wider text-primary uppercase">
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((r) => (
                  <tr key={r.label} className="border-t border-line">
                    <td className="py-1.5 pr-3">{r.label}</td>
                    {r.cells.map((cell, i) => (
                      <td key={MATRIX_ROLES[i].role} className="px-1.5 py-1.5 text-center">
                        <Cell value={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>

        <p className="text-xs text-muted-foreground">
          Nadie puede cambiar su propio rol ni borrar su propia cuenta. La cuenta Super admin no se modifica desde esta pantalla.
        </p>
      </DialogContent>
    </Dialog>
  );
}
