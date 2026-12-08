import { cn } from "@/lib/utils";
import { sameSelection, type ProductionGrid, type ProductionSelection } from "@/lib/production";

/**
 * La tabla de producción: una fila por prenda (y por color), una columna por
 * talla, con el total de cada fila y de cada talla. Con `onSelect` cada
 * cantidad se puede tocar para ver de qué órdenes sale; sin él es una tabla
 * fija para la hoja impresa.
 */
export function ProductionGridTable({
  grid,
  selection = null,
  onSelect,
  className,
}: {
  grid: ProductionGrid;
  selection?: ProductionSelection | null;
  onSelect?: (selection: ProductionSelection | null) => void;
  className?: string;
}) {
  const interactive = Boolean(onSelect);

  function pick(next: ProductionSelection) {
    if (!onSelect) return;
    onSelect(sameSelection(selection, next) ? null : next);
  }

  const numberCell = (value: number, next: ProductionSelection, strong = false) => {
    if (value === 0) return <span className="text-muted-foreground/40">·</span>;
    if (!interactive) return <span className={strong ? "font-extrabold" : "font-bold"}>{value}</span>;
    const on = sameSelection(selection, next);
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => pick(next)}
        className={cn(
          "h-8 min-w-7 rounded-md px-1 text-sm transition-colors md:min-w-8 md:px-1.5",
          strong ? "font-extrabold" : "font-bold",
          on ? "bg-primary text-primary-foreground" : "hover:bg-muted"
        )}
      >
        {value}
      </button>
    );
  };

  return (
    <table className={cn("w-full border-collapse text-[13px]", className)}>
      <thead>
        <tr className="border-b border-border text-xs text-muted-foreground">
          <th scope="col" className="py-2 pr-2 text-left font-semibold">
            Prenda
          </th>
          {grid.sizes.map((size) => (
            <th key={size} scope="col" className="w-8 px-0 py-2 text-center font-semibold md:w-14 md:px-0.5">
              {size}
            </th>
          ))}
          <th scope="col" className="w-10 py-2 pl-1 text-center font-semibold md:w-16">
            Total
          </th>
        </tr>
      </thead>
      <tbody>
        {grid.rows.map((row) => (
          <tr key={row.key} className="border-b border-border/70 last:border-b-0">
            <th scope="row" className="py-1.5 pr-2 text-left font-normal">
              <span className="block leading-snug font-bold">{row.title}</span>
              {(row.part || row.color) && (
                <span className="block text-xs leading-snug text-muted-foreground">
                  {[row.part, row.color].filter(Boolean).join(" · ")}
                </span>
              )}
            </th>
            {grid.sizes.map((size) => (
              <td key={size} className="px-0 py-1 text-center md:px-0.5">
                {numberCell(row.bySize[size] ?? 0, { rowKey: row.key, size })}
              </td>
            ))}
            <td className="py-1 pl-1 text-center">
              {numberCell(row.total, { rowKey: row.key, size: null }, true)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t-2 border-border">
          <th scope="row" className="py-2 pr-2 text-left text-[13px] font-extrabold">
            Piezas a coser
          </th>
          {grid.sizes.map((size) => (
            <td key={size} className="px-0 py-1 text-center md:px-0.5">
              {numberCell(grid.totals[size] ?? 0, { rowKey: null, size }, true)}
            </td>
          ))}
          <td className="py-1 pl-1 text-center">
            <span className="inline-flex h-8 min-w-7 items-center justify-center rounded-md bg-chip-plum px-1 md:min-w-8 md:px-1.5 text-sm font-black text-chip-plum-fg">
              {grid.grandTotal}
            </span>
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
