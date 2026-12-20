import { apiFetch, apiFetchBlob } from "@/lib/api-client";
import { isBalanceOverdue } from "@/lib/order-view";
import type { PaginatedResult } from "@/types/catalog";
import type {
  ApiAdminOrderShipment,
  ApiOrder,
  ApiOrderLink,
  ApiOrderPayment,
  ApiReceiptUrl,
  CancelTransferOrderPayload,
  CreateManualOrderPayload,
  ChangeOrderEmailPayload,
  ChangeOrderTrackingPayload,
  ChangeOrderItemVariantPayload,
  ApiOrderShipment,
  OrderStatus,
  RefundMode,
  ReturnRequestStatus,
  JoinShipmentCandidate,
} from "@/types/orders";
import type { ApiShipmentQuote } from "@/types/shipping";

export interface CancelOrderOptions {
  /** Default `FULL` — se ignora del todo si la orden nunca se pagó (`PENDING`). */
  refundMode?: RefundMode;
  /** Requerido (y solo usado) cuando `refundMode` es `PARTIAL` — decimal en pesos. */
  amount?: number;
}

/** Lo que los apartados por transferencia le piden hoy al equipo (ver `TransferStage` en `lib/order-view.ts`). */
export interface TransferWork {
  /** Comprobantes de anticipo o de saldo subidos y sin validar. */
  receipts: number;
  /** Listos, con el plazo sin recargo ya vencido. */
  overdue: number;
}

export interface OrderService {
  getOrders(): Promise<ApiOrder[]>;
  /** Los pendientes de los apartados, para los avisos del panel: tres llamadas ligeras (dos `limit=1` y una página de los «listos»). */
  getTransferWork(): Promise<TransferWork>;
  getOrder(id: string): Promise<ApiOrder>;
  /**
   * Las órdenes de una clienta, de cualquier estatus: las que llevan su correo y,
   * si tiene cuenta, las de su `userId` — para ver su historial de compras. Una
   * sola página (100): ninguna clienta se acerca a eso.
   */
  getOrdersByCustomer(email: string, userId?: string): Promise<ApiOrder[]>;
  /**
   * Los apartados y pedidos tomados por WhatsApp con ese teléfono, los más recientes primero
   * (hasta 100). La API compara solo los últimos 10 dígitos, así que no importa la lada
   * (`+52 1 55…`) ni cómo se escribió. Con menos de 10 dígitos no se busca: un pedazo de
   * número traería pedidos de otras clientas.
   */
  getOrdersByPhone(phone: string): Promise<ApiOrder[]>;
  updateOrderStatus(
    id: string,
    status: OrderStatus,
    trackingNumber?: string,
    /** Sobreescribe `ApiOrder.carrier` solo para esta orden — típicamente junto con `trackingNumber` al pasar a `SHIPPED`. */
    carrier?: string
  ): Promise<ApiOrder>;
  cancelOrder(id: string, reason: string, options?: CancelOrderOptions): Promise<ApiOrder>;
  /**
   * Cotiza la orden contra todas las paqueterías/servicios habilitados en
   * la cuenta de Enviatodo, sin generar ni cobrar nada — para que el admin
   * elija antes de llamar `createShipment`. Ya viene ordenada de más
   * barata a más cara. Mismas reglas de elegibilidad que `createShipment`,
   * pero sí funciona aunque la orden ya tenga una guía activa.
   */
  quoteShipment(id: string, packageId?: string): Promise<ApiShipmentQuote[]>;
  /**
   * Genera una guía automática vía Enviatodo. Solo aplica a órdenes
   * `PAID`/`PROCESSING` cuyo `shippingMethod` esté automatizado (`EXPRESS`
   * por defecto) — la API rechaza cualquier otro caso con un mensaje ya
   * pensado para mostrarse tal cual (ver `ApiError.message`). `providerId`/
   * `providerServiceId` (de `quoteShipment`) eligen la paquetería — si se
   * omiten, la API usa la que tenga configurada por default.
   */
  createShipment(
    id: string,
    packageId?: string,
    providerId?: string,
    providerServiceId?: string
  ): Promise<ApiOrderShipment>;
  /** Descarga el PDF de la guía — se pide al proveedor en cada llamada, nunca queda cacheado. */
  downloadShipmentLabel(id: string): Promise<Blob>;
  /** Detalle admin de la guía activa (costo real y paquetería elegida) — más ancho que `ApiOrder.shipment`, que es lo que ve el comprador. */
  getAdminShipment(id: string): Promise<ApiAdminOrderShipment>;
  /** Todas las órdenes con una solicitud de devolución en el estatus dado — típicamente `PENDING`, sin resolver. Sin el motivo ni la fecha: eso solo viene en `getOrder`. */
  getReturnRequests(status: ReturnRequestStatus): Promise<ApiOrder[]>;
  /** Cuántas órdenes tienen una solicitud en ese estatus — una sola llamada ligera (`limit=1`), para el aviso del menú. */
  countReturnRequests(status: ReturnRequestStatus): Promise<number>;
  /** Rechaza la solicitud de devolución pendiente de la orden sin reembolsar nada. */
  rejectReturnRequest(id: string, reason: string): Promise<ApiOrder>;
  /**
   * Da por concluida una solicitud de devolución que ya se resolvió con la
   * clienta por otro medio (WhatsApp, teléfono, un cambio): sin reembolso
   * ni rechazo. Le llega un correo de «trámite concluido»; `note`, si
   * viene, va dentro de ese correo.
   */
  resolveReturnRequest(id: string, note?: string): Promise<ApiOrder>;
  /**
   * Agrega/edita/borra la nota interna de la orden — `null` (o vacío) la
   * limpia, cualquier otro string la reemplaza. Un solo endpoint cubre los
   * tres casos. Cualquier rol de backoffice (Admin, Super Admin, Ventas,
   * Marketing) puede llamarlo.
   */
  updateAdminNotes(id: string, adminNotes: string | null): Promise<ApiOrder>;
  /**
   * Corrige la talla/color de una línea sobre pedido (`madeToOrder`) mientras
   * la orden está `PAID`/`PROCESSING` — el cliente se equivocó y avisó. No
   * toca precio, inventario ni estatus, ni manda correo; deja una fila en
   * `ApiOrder.variantChanges`. Cualquier rol de backoffice puede llamarlo.
   */
  changeItemVariant(
    orderId: string,
    itemId: string,
    payload: ChangeOrderItemVariantPayload
  ): Promise<ApiOrder>;
  /**
   * Corrige el correo de una orden de invitado (sin cuenta) cuando el
   * comprador lo escribió mal en checkout y nunca le llegan sus correos. Solo
   * `SUPER_ADMIN` (403 a cualquier otro rol); una orden de una cuenta
   * registrada responde 409 — su correo es un snapshot de la compra. No toca
   * dinero, inventario ni estatus; deja una fila en `ApiOrder.emailChanges`.
   * Con `resendLastEmail` (default `true`) la API re-envía al correo NUEVO el
   * mensaje del estatus actual; el correo anterior no recibe nada. Desde
   * entonces el comprador rastrea la orden con el correo nuevo (+ folio).
   */
  changeOrderEmail(id: string, payload: ChangeOrderEmailPayload): Promise<ApiOrder>;
  /**
   * Corrige el número de guía (y opcionalmente la paquetería) de un envío
   * manual — el número se captura una sola vez, al marcar la orden como
   * `SHIPPED`, y esa llamada no se puede repetir. `ADMIN`/`SUPER_ADMIN`/
   * `SALES` (403 a `MARKETING`); solo `SHIPPED`/`DELIVERED` (409 si no) y 409
   * también si la orden tiene una guía activa de Enviatodo, cuyo número es el
   * registro de la paquetería. No toca dinero, inventario ni estatus; deja
   * una fila en `ApiOrder.trackingChanges`. Con `resendLastEmail` la API
   * re-envía el correo de «enviado» (solo mientras sigue `SHIPPED`).
   */
  changeOrderTracking(id: string, payload: ChangeOrderTrackingPayload): Promise<ApiOrder>;
  /**
   * `POST /v1/orders/:id/resend-email` (ADMIN/SUPER_ADMIN/SALES, sin body) —
   * reenvía al correo actual del pedido el correo de su estatus actual, para
   * cuando el comprador dice que no le llegó. A diferencia de los correos
   * automáticos la API espera al proveedor: un 2xx significa que se entregó
   * al proveedor de correo. 409 si el pedido sigue pendiente, si la plantilla
   * está desactivada o si ya se reenvió hace menos de un minuto; 502 si el
   * proveedor lo rechazó. Devuelve la orden con `emailResends` actualizado.
   */
  resendOrderEmail(id: string): Promise<ApiOrder>;

  // ── Pedidos por transferencia (apartado) — ADMIN/SUPER_ADMIN/SALES/MARKETING, nunca SUPPORT.
  /** Alta manual. El enlace de la clienta (`link.token`) solo se devuelve aquí y en `regenerateOrderLink`. */
  createManualOrder(payload: CreateManualOrderPayload): Promise<{ order: ApiOrder; link: ApiOrderLink }>;
  regenerateOrderLink(id: string): Promise<ApiOrderLink>;
  getOrderPayments(id: string): Promise<ApiOrderPayment[]>;
  /** URL firmada (~5 min): pedirla al abrir el comprobante, nunca guardarla. */
  getReceiptUrl(orderId: string, paymentId: string): Promise<ApiReceiptUrl>;
  /** El archivo del comprobante (imagen o PDF) para el visor del panel. */
  getReceiptBlob(orderId: string, paymentId: string): Promise<Blob>;
  approvePayment(orderId: string, paymentId: string): Promise<ApiOrder>;
  rejectPayment(orderId: string, paymentId: string, reason: string): Promise<ApiOrder>;
  markOrderReady(id: string): Promise<ApiOrder>;
  /** Envío conjunto: los paquetes de la misma clienta a los que se puede unir este pedido. */
  getJoinCandidates(id: string): Promise<JoinShipmentCandidate[]>;
  /** Une este pedido al paquete de `withOrderId` (avisa a la clienta por WhatsApp y correo). */
  joinShipment(id: string, withOrderId: string): Promise<ApiOrder>;
  /** Saca este pedido de su paquete; desde el base, deshace todo el paquete. */
  leaveShipment(id: string): Promise<ApiOrder>;
  /** Confirma un apartado que registró el asistente (por confirmar): emite el enlace (una sola vez) y avisa a la clienta. */
  confirmOrderDraft(id: string): Promise<{ order: ApiOrder; link: ApiOrderLink }>;
  /** Cancela un apartado abierto: no toca Stripe; el reembolso manual solo se registra. */
  cancelTransferOrder(id: string, payload: CancelTransferOrderPayload): Promise<ApiOrder>;
}

export class RestOrderService implements OrderService {
  createManualOrder(payload: CreateManualOrderPayload) {
    return apiFetch<{ order: ApiOrder; link: ApiOrderLink }>("/v1/orders/manual", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  regenerateOrderLink(id: string) {
    return apiFetch<ApiOrderLink>(`/v1/orders/${id}/link`, { method: "POST" });
  }

  getOrderPayments(id: string) {
    return apiFetch<ApiOrderPayment[]>(`/v1/orders/${id}/payments`);
  }

  getReceiptBlob(orderId: string, paymentId: string) {
    return apiFetchBlob(`/v1/orders/${orderId}/payments/${paymentId}/receipt/file`);
  }

  getReceiptUrl(orderId: string, paymentId: string) {
    return apiFetch<ApiReceiptUrl>(`/v1/orders/${orderId}/payments/${paymentId}/receipt`);
  }

  approvePayment(orderId: string, paymentId: string) {
    return apiFetch<ApiOrder>(`/v1/orders/${orderId}/payments/${paymentId}/approve`, {
      method: "POST",
    });
  }

  rejectPayment(orderId: string, paymentId: string, reason: string) {
    return apiFetch<ApiOrder>(`/v1/orders/${orderId}/payments/${paymentId}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  }

  confirmOrderDraft(id: string) {
    return apiFetch<{ order: ApiOrder; link: ApiOrderLink }>(`/v1/orders/${id}/confirm`, { method: "POST" });
  }

  markOrderReady(id: string) {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/ready`, { method: "POST" });
  }

  getJoinCandidates(id: string) {
    return apiFetch<JoinShipmentCandidate[]>(`/v1/orders/${id}/join-candidates`);
  }

  joinShipment(id: string, withOrderId: string) {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/join-shipment`, {
      method: "POST",
      body: JSON.stringify({ withOrderId }),
    });
  }

  leaveShipment(id: string) {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/join-shipment`, { method: "DELETE" });
  }

  cancelTransferOrder(id: string, payload: CancelTransferOrderPayload) {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async getOrders(): Promise<ApiOrder[]> {
    // Filtering (status/email/orderNumber) is done client-side over this
    // list, same pattern as the product catalog. Used to cap at a single
    // `limit=100` page assuming the store would never grow past that — it
    // did, and that silently undercounted `/ordenes`'s "Total" once there
    // were more than 100 orders. Fetches every page instead now, the first
    // one sequentially (to learn `totalPages`) and the rest in parallel.
    const PAGE_LIMIT = 100;
    const first = await apiFetch<PaginatedResult<ApiOrder>>(
      `/v1/orders?limit=${PAGE_LIMIT}&page=1`
    );
    if (first.totalPages <= 1) return first.items;

    const restPages = await Promise.all(
      Array.from({ length: first.totalPages - 1 }, (_, i) =>
        apiFetch<PaginatedResult<ApiOrder>>(
          `/v1/orders?limit=${PAGE_LIMIT}&page=${i + 2}`
        )
      )
    );
    return [...first.items, ...restPages.flatMap((page) => page.items)];
  }

  async getTransferWork(): Promise<TransferWork> {
    const base = "/v1/orders?paymentMode=TRANSFER";
    const [receipts, ready] = await Promise.all([
      apiFetch<PaginatedResult<ApiOrder>>(`${base}&status=DEPOSIT_UNDER_REVIEW&status=BALANCE_UNDER_REVIEW&limit=1`),
      // Los «listos» se traen completos (una página de 100): la API no filtra por plazo vencido.
      apiFetch<PaginatedResult<ApiOrder>>(`${base}&status=READY&limit=100`),
    ]);
    const now = new Date();
    return {
      receipts: receipts.total,
      overdue: ready.items.filter((o) => isBalanceOverdue(o, now)).length,
    };
  }

  async getOrder(id: string): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}`);
  }

  async getOrdersByCustomer(email: string, userId?: string): Promise<ApiOrder[]> {
    const wanted = email.trim().toLowerCase();
    const [byEmail, byUser] = await Promise.all([
      apiFetch<PaginatedResult<ApiOrder>>(`/v1/orders?email=${encodeURIComponent(email.trim())}&limit=100&page=1`),
      userId
        ? apiFetch<PaginatedResult<ApiOrder>>(`/v1/orders?userId=${encodeURIComponent(userId)}&limit=100&page=1`)
        : Promise.resolve(null),
    ]);
    // `email` es una búsqueda parcial (ILIKE) en la API: «ana@x.com» también trae
    // «mariana@x.com». Aquí se afina a coincidencia exacta; lo de `userId` ya es exacto.
    const merged = new Map<string, ApiOrder>();
    for (const o of byEmail.items) if ((o.email ?? "").toLowerCase() === wanted) merged.set(o.id, o);
    for (const o of byUser?.items ?? []) merged.set(o.id, o);
    return [...merged.values()];
  }

  async getOrdersByPhone(phone: string): Promise<ApiOrder[]> {
    const digits = phone.replace(/\D/g, "").slice(-10);
    if (digits.length < 10) return [];
    const page = await apiFetch<PaginatedResult<ApiOrder>>(`/v1/orders?phone=${digits}&limit=100&page=1`);
    return page.items;
  }

  async updateOrderStatus(
    id: string,
    status: OrderStatus,
    trackingNumber?: string,
    carrier?: string
  ): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, trackingNumber, carrier }),
    });
  }

  async cancelOrder(
    id: string,
    reason: string,
    options?: CancelOrderOptions
  ): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason, ...options }),
    });
  }

  async quoteShipment(id: string, packageId?: string): Promise<ApiShipmentQuote[]> {
    const qs = packageId ? `?packageId=${encodeURIComponent(packageId)}` : "";
    return apiFetch<ApiShipmentQuote[]>(`/v1/orders/${id}/shipment/quotes${qs}`);
  }

  async createShipment(
    id: string,
    packageId?: string,
    providerId?: string,
    providerServiceId?: string
  ): Promise<ApiOrderShipment> {
    return apiFetch<ApiOrderShipment>(`/v1/orders/${id}/shipment`, {
      method: "POST",
      body: JSON.stringify({
        packageId,
        providerId: providerId ? Number(providerId) : undefined,
        providerServiceId: providerServiceId ? Number(providerServiceId) : undefined,
      }),
    });
  }

  async downloadShipmentLabel(id: string): Promise<Blob> {
    return apiFetchBlob(`/v1/orders/${id}/shipment/label`);
  }

  async getAdminShipment(id: string): Promise<ApiAdminOrderShipment> {
    return apiFetch<ApiAdminOrderShipment>(`/v1/orders/${id}/shipment`);
  }

  async countReturnRequests(status: ReturnRequestStatus): Promise<number> {
    const result = await apiFetch<PaginatedResult<ApiOrder>>(
      `/v1/orders?returnRequestStatus=${status}&limit=1`
    );
    return result.total;
  }

  async getReturnRequests(status: ReturnRequestStatus): Promise<ApiOrder[]> {
    // Todas las páginas (antes solo la primera, de 100): el historial de
    // devoluciones resueltas puede pasar de eso con el tiempo.
    const PAGE_LIMIT = 100;
    const first = await apiFetch<PaginatedResult<ApiOrder>>(
      `/v1/orders?returnRequestStatus=${status}&limit=${PAGE_LIMIT}&page=1`
    );
    if (first.totalPages <= 1) return first.items;

    const restPages = await Promise.all(
      Array.from({ length: first.totalPages - 1 }, (_, i) =>
        apiFetch<PaginatedResult<ApiOrder>>(
          `/v1/orders?returnRequestStatus=${status}&limit=${PAGE_LIMIT}&page=${i + 2}`
        )
      )
    );
    return [...first.items, ...restPages.flatMap((page) => page.items)];
  }

  async rejectReturnRequest(id: string, reason: string): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/return-request/reject`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  }

  async resolveReturnRequest(id: string, note?: string): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/return-request/resolve`, {
      method: "POST",
      body: JSON.stringify(note ? { note } : {}),
    });
  }

  async updateAdminNotes(id: string, adminNotes: string | null): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/admin-notes`, {
      method: "PATCH",
      body: JSON.stringify({ adminNotes }),
    });
  }

  async changeItemVariant(
    orderId: string,
    itemId: string,
    payload: ChangeOrderItemVariantPayload
  ): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${orderId}/items/${itemId}/variant`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async changeOrderEmail(id: string, payload: ChangeOrderEmailPayload): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/email`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async changeOrderTracking(id: string, payload: ChangeOrderTrackingPayload): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/tracking`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async resendOrderEmail(id: string): Promise<ApiOrder> {
    return apiFetch<ApiOrder>(`/v1/orders/${id}/resend-email`, { method: "POST" });
  }
}

export const orderService: OrderService = new RestOrderService();
