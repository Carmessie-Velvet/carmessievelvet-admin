import { StatusChip } from "@/components/ui/status-chip";
import { STATUS_TONE } from "@/lib/order-view";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/types/orders";

/** Etiqueta del estatus de una orden, con el color del diseño nuevo. */
export function OrderStatusChip({
  status,
  className,
}: {
  status: OrderStatus;
  className?: string;
}) {
  return (
    <StatusChip tone={STATUS_TONE[status]} className={className}>
      {ORDER_STATUS_LABEL[status]}
    </StatusChip>
  );
}
