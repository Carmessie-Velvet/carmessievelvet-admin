export type OrderStatus =
  | "PENDING"
  | "PAID"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED"
  // Solo pedidos por transferencia (apartado), nunca Stripe — ver
  // api-carmessie/docs/TRANSFER-ORDERS-HANDOFF.md.
  | "PENDING_APPROVAL"
  | "AWAITING_DEPOSIT"
  | "DEPOSIT_UNDER_REVIEW"
  | "RESERVED"
  | "READY"
  | "BALANCE_UNDER_REVIEW";

export type OrderPaymentMode = "STRIPE" | "TRANSFER";
export type OrderChannel = "WEB" | "WHATSAPP" | "INSTAGRAM" | "ADMIN";

/** `POST /orders/:id/cancel` — cuánto reembolsar. Ignorado si la orden es `PENDING` (nunca se cobró). */
export type RefundMode = "FULL" | "FULL_MINUS_SHIPPING" | "PARTIAL";

export type ReturnRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "RESOLVED";

/**
 * Solicitud de devolución que el comprador manda por su cuenta
 * (`POST /store/orders/return-request`, público) sobre una orden ya
 * `DELIVERED` — el admin la aprueba (reembolsando vía `/cancel`), la
 * rechaza (`/return-request/reject`) o la da por concluida porque ya se
 * resolvió con la clienta por otro medio (`/return-request/resolve`,
 * `RESOLVED`), nunca la crea. `resolvedAt`/
 * `resolutionNote`/`refundMode`/`refundedAmount` solo se llenan una vez
 * resuelta.
 */
export interface ApiReturnRequest {
  id: string;
  status: ReturnRequestStatus;
  reason: string;
  createdAt: string;
  resolvedAt?: string;
  resolutionNote?: string;
  refundMode?: RefundMode;
  refundedAmount?: number;
}

/**
 * Dirección estructurada (reemplazó `line1`/`line2` cuando se agregó la
 * generación automática de guías Enviatodo/Estafeta, que necesita calle,
 * número y colonia por separado). `state` lo calcula la API a partir de
 * `stateCode` — nunca se manda, solo se lee.
 */
export interface ShippingAddress {
  fullName: string;
  phone: string;
  street: string;
  extNumber: string;
  intNumber?: string;
  suburb: string;
  city: string;
  state?: string;
  stateCode: string;
  postalCode: string;
  country?: string;
  reference?: string;
}

/** `GET/POST /orders/:id/shipment` — estado público de una guía Enviatodo. */
export interface ApiOrderShipment {
  carrier: string;
  trackingId?: string;
  carrierStatus?: string;
  carrierStatusAt?: string;
  createdAt: string;
}

/**
 * `GET /orders/:id/shipment` (endpoint dedicado, no el `shipment` embebido
 * en `ApiOrder`) — mismo shape que `ApiOrderShipment` más el detalle de
 * costo/paquetería real que solo ve el admin, nunca el comprador.
 */
export interface ApiAdminOrderShipment extends ApiOrderShipment {
  providerId: number;
  providerServiceId: number;
  providerServiceName?: string;
  /** Lo que Enviatodo cobró de verdad por esta guía — no lo que pagó el comprador (`shippingTotal`, congelado desde la compra). */
  quotedAmount?: number;
}

/**
 * Una prenda comprada dentro de una línea de producto tipo set
 * (`category.type: "SET"`, ver `carmessievelvet-admin`'s soporte de sets en
 * `/productos`) — snapshot al momento de la compra, igual que
 * `productName`/`productSku` en `OrderItem`. Solo presente en `OrderItem.selections`.
 */
export interface OrderItemSelection {
  id: string;
  componentName: string;
  position: number;
  size: string;
  color?: string;
}

export interface OrderItem {
  id: string;
  productId?: string;
  productName: string;
  productSku?: string;
  productImage?: string;
  /**
   * `null` para una línea de un producto tipo set — la talla se elige por
   * prenda ahí, no por el producto. Ver `selections`.
   */
  size: string | null;
  /**
   * Color elegido para esta línea, snapshot al momento de la compra — solo
   * en una línea de un producto `SIMPLE` (que puede ofrecer más de un color
   * por talla, ver "Varios colores en un producto SIMPLE" en `CLAUDE.md`).
   * Ausente en una línea de un producto tipo set, donde el color vive por
   * prenda en `selections`, y en una orden de antes de que este campo
   * existiera.
   */
  color?: string;
  /**
   * Solo presente (y no vacío) en una línea de un producto `category.type:
   * "SET"` — una entrada por cada prenda comprada. `quantity` de la línea
   * aplica a cada prenda por igual (comprar `quantity: 2` de un set son 2
   * sets completos, cada uno con las mismas prendas/tallas/colores).
   */
  selections?: OrderItemSelection[];
  quantity: number;
  /** El producto era sobre pedido al momento de la compra. */
  madeToOrder: boolean;
  unitPrice: number;
  discountPercentage: number;
  unitFinalPrice: number;
  lineTotal: number;
}

export interface ApiOrder {
  id: string;
  /**
   * Empieza como el mismo folio temporal aleatorio `TMP-XXXXXXXX` que
   * `temporaryOrderNumber` (2026-09-24) — se promueve al folio oficial
   * `CM-XXXXXX`, consecutivo y sin huecos, solo cuando el pago se confirma
   * (así un checkout abandonado o un pago fallido nunca quema un número).
   * Una orden real ya pagada siempre tiene aquí el folio `CM-`.
   */
  orderNumber: string;
  /**
   * El folio temporal original — nunca se sobreescribe, a diferencia de
   * `orderNumber` arriba, así que sigue siendo un registro permanente y
   * buscable aunque `orderNumber` ya se haya promovido al folio oficial.
   * `undefined` en una orden de antes de que este campo existiera.
   */
  temporaryOrderNumber?: string;
  status: OrderStatus;
  userId?: string;
  /** Ausente en un pedido por transferencia tomado sin correo. Todo pedido de Stripe lo trae. */
  email?: string;
  /** Ausente en un pedido por transferencia hasta que se liquida el saldo. */
  shippingAddress?: ShippingAddress;
  paymentMode?: OrderPaymentMode;
  channel?: OrderChannel;
  /** Solo pedidos por transferencia (apartado). */
  customerName?: string;
  customerPhone?: string;
  /** Anticipo requerido (pesos). */
  depositAmount?: number;
  /** Recargo congelado al liquidar (pesos); mientras `READY` el vivo está en el enlace público. */
  lateFee?: number;
  balanceDue?: number;
  readyAt?: string;
  balanceDueAt?: string;
  forfeitAt?: string;
  /** Reembolso hecho a mano al cancelar (pesos) — solo se registra, no mueve dinero. */
  manualRefund?: number;
  manualRefundNote?: string;
  payments?: ApiOrderPayment[];
  currency: string;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  /** Código del método de envío elegido (catálogo en Ajustes · Envíos y guías). Ausente en un pedido por transferencia hasta que se liquida. */
  shippingMethod?: string;
  /** Snapshot de la descripción del método al momento de la compra. */
  shippingMethodDescription?: string;
  /**
   * Paquetería (ej. "Correos de México", "Estafeta") — snapshot del catálogo
   * de métodos de envío al momento de la compra, pero un admin puede
   * sobreescribirla para esta orden puntual vía `PATCH /orders/:id/status`
   * (típicamente junto con `trackingNumber` al pasar a `SHIPPED` en un envío
   * `STANDARD`, que siempre es manual). Ausente en órdenes viejas o si el
   * método de envío nunca tuvo `carrier` configurado.
   */
  carrier?: string;
  total: number;
  couponCode?: string;
  items: OrderItem[];
  paidAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  trackingNumber?: string;
  /**
   * Guía automática de Enviatodo/Estafeta, si ya se generó una — `undefined`
   * para órdenes `STANDARD` (siempre manuales) o `EXPRESS` sin guía todavía.
   */
  shipment?: ApiOrderShipment;
  /** Decimal en pesos, `0` hasta el primer reembolso (total o parcial). */
  refundedAmount: number;
  /** `undefined` salvo que el comprador haya mandado una solicitud de devolución post-entrega. */
  returnRequest?: ApiReturnRequest | null;
  notes?: string;
  /**
   * Nota interna del backoffice (2026-09-24) — distinta de `notes` arriba,
   * que llena el comprador en checkout y que la API le agrega sistema
   * (`OVERSELL`, `payment_failed`); `adminNotes` es de uso exclusivo del
   * equipo, nunca visible para el comprador. Cualquier rol de backoffice
   * puede leerla y escribirla (`PATCH /orders/:id/admin-notes`) — antes de
   * 2026-10-08 la escritura era solo ADMIN/SUPER_ADMIN.
   */
  adminNotes?: string;
  adminNotesUpdatedAt?: string;
  adminNotesUpdatedByUserId?: string;
  /**
   * Bitácora de correcciones de talla/color hechas por el backoffice
   * (`PATCH /orders/:id/items/:itemId/variant`), del más viejo al más nuevo.
   * Solo viene en lecturas/escrituras de una orden — `undefined` en el
   * listado paginado `GET /orders`, y el comprador nunca la ve.
   */
  variantChanges?: OrderItemVariantChange[];
  /**
   * Bitácora de correcciones del correo del comprador en una orden de
   * invitado (`PATCH /orders/:id/email`), de la más vieja a la más nueva.
   * Viene en `GET /orders/:id` y en la respuesta de ese `PATCH` — `undefined`
   * en el listado paginado `GET /orders`, y el comprador nunca la ve.
   */
  emailChanges?: OrderEmailChange[];
  /**
   * Bitácora de correcciones del número de guía de un envío manual
   * (`PATCH /orders/:id/tracking`), de la más vieja a la más nueva. Mismas
   * reglas de presencia que `emailChanges`: viene en `GET /orders/:id` y en
   * la respuesta de ese `PATCH`, `undefined` en el listado paginado, y el
   * comprador nunca la ve.
   */
  trackingChanges?: OrderTrackingChange[];
  /**
   * Bitácora de reenvíos manuales del correo de estatus
   * (`POST /orders/:id/resend-email`), del más viejo al más nuevo. Mismas
   * reglas de presencia que `emailChanges`: viene en `GET /orders/:id` y en
   * la respuesta de ese `POST`, `undefined` en el listado paginado, y el
   * comprador nunca la ve.
   */
  emailResends?: OrderEmailResend[];
  /**
   * Envío conjunto (2026-12-19): el pedido base al que se unió este (viaja en
   * su paquete) y los pedidos unidos a este (si es el base). Solo vienen en
   * `GET /orders/:id` y en las respuestas de unir/separar; `undefined` en el listado.
   */
  shipWith?: ShipmentGroupLink;
  joinedOrders?: ShipmentGroupLink[];
  createdAt: string;
  updatedAt: string;
}

export interface ShipmentGroupLink {
  id: string;
  orderNumber: string;
  status: OrderStatus;
}

/** Un paquete al que se puede unir un pedido (`GET /orders/:id/join-candidates`). */
export interface JoinShipmentCandidate {
  /** Id del pedido base del paquete. */
  id: string;
  orderNumber: string;
  status: OrderStatus;
  /** Prendas que ya lleva el paquete. */
  groupPieces: number;
  /** Prendas del pedido que se quiere unir. */
  pieces: number;
  maxPieces: number;
  fits: boolean;
}

/** Una corrección de talla/color — en un set, una fila por cada prenda que cambió. */
export interface OrderItemVariantChange {
  id: string;
  orderItemId: string;
  /** Solo en una línea de set — cuál prenda cambió. */
  orderItemSelectionId?: string | null;
  componentName?: string | null;
  previousSize?: string | null;
  previousColor?: string | null;
  newSize?: string | null;
  newColor?: string | null;
  reason: string;
  changedByUserId?: string | null;
  createdAt: string;
}

/**
 * Body de `PATCH /orders/:id/items/:itemId/variant`. Una línea simple manda
 * `size` (+ `color` si esa talla ofrece varios); una línea de set manda
 * `selections` solo con las prendas que cambian. Nunca ambos.
 */
export interface ChangeOrderItemVariantPayload {
  size?: string;
  color?: string;
  selections?: { componentId: string; size: string; color?: string }[];
  reason: string;
}

/** Una corrección del correo de una orden de invitado — `previousEmail` ya no sirve para rastrear la orden. */
export interface OrderEmailChange {
  id: string;
  previousEmail: string;
  newEmail: string;
  reason: string;
  changedByUserId?: string;
  createdAt: string;
}

/**
 * Body de `PATCH /orders/:id/email` (`SUPER_ADMIN` únicamente, y solo para
 * una orden de invitado — `userId` vacío; la de una cuenta registrada la
 * rechaza con 409). La API recorta y pasa a minúsculas `email`. Con
 * `resendLastEmail` (default `true` del lado de la API) re-envía al correo
 * NUEVO el mensaje del estatus actual; el correo anterior nunca se avisa.
 */
export interface ChangeOrderEmailPayload {
  email: string;
  reason: string;
  resendLastEmail?: boolean;
}

/** Un reenvío manual del correo de estatus (`POST /orders/:id/resend-email`). `templateKey` es el correo que se mandó (`PAID`, `SHIPPED`...), `sentTo` la dirección a la que fue en ese momento. */
export interface OrderEmailResend {
  id: string;
  templateKey: string;
  sentTo: string;
  sentByUserId?: string | null;
  createdAt: string;
}

/** Una corrección del número de guía — `previousTrackingNumber` es `null` si la orden se envió sin número y este cambio lo agregó. */
export interface OrderTrackingChange {
  id: string;
  previousTrackingNumber?: string | null;
  newTrackingNumber: string;
  previousCarrier?: string | null;
  newCarrier?: string | null;
  reason: string;
  changedByUserId?: string;
  createdAt: string;
}

/**
 * Body de `PATCH /orders/:id/tracking` (`ADMIN`/`SUPER_ADMIN`/`SALES`, solo
 * una orden `SHIPPED`/`DELIVERED` cuya guía se capturó a mano — una con guía
 * activa de Enviatodo la rechaza con 409). La API recorta los textos.
 * `carrier` es opcional: omitirlo deja la paquetería como está. Con
 * `resendLastEmail` (default `true` del lado de la API) re-envía el correo de
 * «enviado» con la guía corregida, pero solo mientras la orden sigue
 * `SHIPPED`.
 */
export interface ChangeOrderTrackingPayload {
  trackingNumber: string;
  carrier?: string;
  reason: string;
  resendLastEmail?: boolean;
}

/** Estatus en los que la API deja corregir la guía de un envío manual. */
export const TRACKING_CHANGE_ELIGIBLE_STATUSES: OrderStatus[] = ["SHIPPED", "DELIVERED"];

/**
 * Roles que pueden corregir la guía (`PATCH /orders/:id/tracking`) — quienes
 * trabajan órdenes. `MARKETING` queda fuera, igual que en la API. Solo para
 * no ofrecer el botón de más: la autoridad real es el 403 de la API.
 */
export const TRACKING_CHANGE_ROLES: readonly string[] = ["ADMIN", "SUPER_ADMIN", "SALES"];

/**
 * Cómo se llama, para el equipo, el correo que se manda en cada estatus
 * (`POST /orders/:id/resend-email` reenvía el del estatus actual). Es también
 * la lista de estatus que tienen correo que reenviar: `PENDING` no aparece —
 * la API lo rechaza con 409, así que ni se ofrece el botón. Las claves son las
 * mismas que `templateKey` en `OrderEmailResend`.
 */
export const RESEND_EMAIL_LABEL: Partial<Record<OrderStatus, string>> = {
  PAID: "Pago confirmado",
  PROCESSING: "En empaquetado",
  SHIPPED: "Enviado",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
  REFUNDED: "Reembolsado",
  PARTIALLY_REFUNDED: "Reembolsado parcialmente",
};

/**
 * Cómo se llama cada correo que puede reenviarse, por su `templateKey` — los
 * de cada estatus más `SHIPMENT_CREATED`, el de «tu guía de envío ya está
 * lista» que la API reenvía cuando el pedido está en preparación y ya tiene
 * guía (un pedido Express llega a ese estatus generando la guía, así que el de
 * «en preparación» no es el que su comprador recibió y no trae la guía).
 */
export const RESEND_TEMPLATE_LABEL: Record<string, string> = {
  ...RESEND_EMAIL_LABEL,
  SHIPMENT_CREATED: "Guía generada",
};

/**
 * El correo que reenviaría hoy `POST /orders/:id/resend-email` para esta orden
 * (`undefined` si no hay ninguno: un pedido `PENDING`). Refleja `pickResendEmail`
 * de la API: `PROCESSING` con guía activa → «Guía generada»; el resto, el del
 * estatus. `order.shipment` es siempre la guía activa (no cancelada).
 */
export function resendEmailLabelFor(order: {
  status: OrderStatus;
  shipment?: unknown;
}): string | undefined {
  if (order.status === "PROCESSING" && order.shipment) {
    return RESEND_TEMPLATE_LABEL.SHIPMENT_CREATED;
  }
  return RESEND_EMAIL_LABEL[order.status];
}

/**
 * Roles que pueden reenviar el correo de un pedido — quienes trabajan órdenes
 * más atención al cliente (`SUPPORT`, para quien contesta «no me llegó»).
 * `MARKETING` queda fuera, igual que en la API. Solo para no ofrecer el botón
 * de más: la autoridad real es el 403.
 */
export const RESEND_EMAIL_ROLES: readonly string[] = ["ADMIN", "SUPER_ADMIN", "SALES", "SUPPORT"];

/** Estatus en los que la API todavía deja corregir la talla/color de una línea sobre pedido. */
export const VARIANT_CHANGE_ELIGIBLE_STATUSES: OrderStatus[] = ["PAID", "PROCESSING"];

/**
 * The only manual status an order can move to next, mirroring the API's
 * `ALLOWED_TRANSITIONS` intersected with `MANUAL_STATUSES`
 * (`order-status.util.ts`) — PAID only comes from the Stripe webhook,
 * CANCELLED/REFUNDED only from the cancel endpoint, so there's never more
 * than one manual next step to offer.
 */
export const NEXT_MANUAL_STATUS: Record<OrderStatus, OrderStatus | null> = {
  PENDING: null,
  PAID: "PROCESSING",
  PROCESSING: "SHIPPED",
  SHIPPED: "DELIVERED",
  DELIVERED: null,
  CANCELLED: null,
  REFUNDED: null,
  PARTIALLY_REFUNDED: null,
  // Los estados de apartado se mueven con endpoints dedicados, nunca con PATCH /status.
  PENDING_APPROVAL: null,
  AWAITING_DEPOSIT: null,
  DEPOSIT_UNDER_REVIEW: null,
  RESERVED: null,
  READY: null,
  BALANCE_UNDER_REVIEW: null,
};

export const CANCELLABLE_STATUSES: OrderStatus[] = [
  "PENDING",
  "PAID",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
];

/**
 * Métodos de envío para los que el backend genera y da seguimiento a una
 * guía Enviatodo/Estafeta automáticamente (`SHIPPING_AUTOMATED_METHOD_CODES`,
 * default solo `EXPRESS`) — mirrored aquí únicamente para decidir qué
 * controles manuales mostrar en el detalle de la orden; la autoridad real
 * sigue siendo el rechazo del backend en `POST /orders/:id/shipment`.
 */
const AUTOMATED_SHIPPING_METHODS = ["EXPRESS"];

export function isAutomatedShipping(method?: string): boolean {
  return !!method && AUTOMATED_SHIPPING_METHODS.includes(method.toUpperCase());
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Pendiente",
  PAID: "Pagada",
  PROCESSING: "En proceso",
  SHIPPED: "Enviada",
  DELIVERED: "Entregada",
  CANCELLED: "Cancelada",
  REFUNDED: "Reembolsada",
  PARTIALLY_REFUNDED: "Reembolso parcial",
  PENDING_APPROVAL: "Por confirmar",
  AWAITING_DEPOSIT: "Esperando anticipo",
  DEPOSIT_UNDER_REVIEW: "Anticipo por validar",
  RESERVED: "Apartado",
  READY: "Listo para liquidar",
  BALANCE_UNDER_REVIEW: "Saldo por validar",
};

export const RETURN_REQUEST_STATUS_LABEL: Record<ReturnRequestStatus, string> = {
  PENDING: "Pendiente",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  RESOLVED: "Concluida",
};

export const REFUND_MODE_LABEL: Record<RefundMode, string> = {
  FULL: "Total",
  FULL_MINUS_SHIPPING: "Total menos envío",
  PARTIAL: "Monto parcial",
};

/** Compartido entre las listas/detalle de órdenes y el dashboard — un solo lugar para el color de cada badge de estatus. */
export function statusBadgeVariant(status: OrderStatus): "default" | "secondary" | "destructive" {
  if (status === "CANCELLED" || status === "REFUNDED" || status === "PARTIALLY_REFUNDED") {
    return "destructive";
  }
  if (
    status === "PENDING" ||
    status === "PENDING_APPROVAL" ||
    status === "AWAITING_DEPOSIT" ||
    status === "DEPOSIT_UNDER_REVIEW" ||
    status === "BALANCE_UNDER_REVIEW"
  ) {
    return "secondary";
  }
  return "default";
}

export type OrderPaymentKind = "DEPOSIT" | "BALANCE";
export type OrderPaymentStatus = "UNDER_REVIEW" | "APPROVED" | "REJECTED";

/** Un comprobante de transferencia (anticipo o saldo). El archivo se ve con una URL firmada de ~5 min. */
export interface ApiOrderPayment {
  id: string;
  kind: OrderPaymentKind;
  status: OrderPaymentStatus;
  amount: number;
  lateFee: number;
  shipping: number;
  receiptMime: string;
  submittedAt: string;
  reviewedAt?: string | null;
  reviewedByUserId?: string | null;
  rejectionReason?: string | null;
}

export interface ApiReceiptUrl {
  url: string;
  expiresInSeconds: number;
  mime: string;
}

export interface ApiOrderLink {
  token: string;
  /** Null si el API no tiene `FRONTEND_URL` configurado. */
  url: string | null;
}

export interface CreateManualOrderPayload {
  items: {
    productId: string;
    quantity: number;
    /** Producto simple. */
    size?: string;
    color?: string;
    /** Set (`category.type: "SET"`): una entrada por prenda; excluyente con `size`. */
    selections?: { componentId: string; size: string; color?: string }[];
  }[];
  couponCode?: string;
  customerName: string;
  customerPhone: string;
  email?: string;
  channel: "WHATSAPP" | "INSTAGRAM" | "ADMIN";
  notes?: string;
  /** Enviar junto con un pedido anterior de la misma clienta que aún no sale. */
  shipWithOrderId?: string;
}

export interface CancelTransferOrderPayload {
  reason: string;
  /** Pesos devueltos a mano (opcional). */
  manualRefundAmount?: number;
  manualRefundNote?: string;
}
