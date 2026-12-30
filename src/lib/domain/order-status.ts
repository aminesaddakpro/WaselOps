import type { ConfirmationStatus, OrderSource, OrderStatus, ShipmentStatus } from "@prisma/client";

export const ORDER_STATUSES: OrderStatus[] = [
  "NEW",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "CANCELLED",
  "READY_FOR_SHIPMENT",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "RETURNED",
  "FAILED_DELIVERY",
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; tone: StatusTone; group: "open" | "closed-positive" | "closed-negative" }
> = {
  NEW: { label: "Nouvelle", tone: "blue", group: "open" },
  PENDING_CONFIRMATION: { label: "À confirmer", tone: "amber", group: "open" },
  CONFIRMED: { label: "Confirmée", tone: "cyan", group: "open" },
  CANCELLED: { label: "Annulée", tone: "grey", group: "closed-negative" },
  READY_FOR_SHIPMENT: { label: "Prête à expédier", tone: "indigo", group: "open" },
  SHIPPED: { label: "Expédiée", tone: "indigo", group: "open" },
  IN_TRANSIT: { label: "En transit", tone: "indigo", group: "open" },
  OUT_FOR_DELIVERY: { label: "En livraison", tone: "indigo", group: "open" },
  DELIVERED: { label: "Livrée", tone: "green", group: "closed-positive" },
  RETURNED: { label: "Retournée", tone: "red", group: "closed-negative" },
  FAILED_DELIVERY: { label: "Échec de livraison", tone: "red", group: "open" },
};

export type StatusTone = "blue" | "amber" | "cyan" | "indigo" | "green" | "red" | "grey";

export const CONFIRMATION_META: Record<ConfirmationStatus, { label: string; tone: StatusTone }> = {
  UNCONFIRMED: { label: "Non confirmée", tone: "grey" },
  CONFIRMED: { label: "Confirmée", tone: "green" },
  CANCELLED_BY_CUSTOMER: { label: "Annulée par le client", tone: "red" },
  NO_ANSWER: { label: "Sans réponse", tone: "amber" },
  WRONG_NUMBER: { label: "Numéro erroné", tone: "red" },
  POSTPONED: { label: "Reportée", tone: "amber" },
};

export const SHIPMENT_STATUS_META: Record<ShipmentStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: "En attente", tone: "grey" },
  CREATED: { label: "Créée", tone: "blue" },
  PICKED_UP: { label: "Ramassée", tone: "indigo" },
  IN_TRANSIT: { label: "En transit", tone: "indigo" },
  OUT_FOR_DELIVERY: { label: "En livraison", tone: "cyan" },
  DELIVERED: { label: "Livrée", tone: "green" },
  RETURNED: { label: "Retournée", tone: "red" },
  FAILED: { label: "Échec", tone: "red" },
  CANCELLED: { label: "Annulée", tone: "grey" },
};

/**
 * Allowed status transitions. Enforced server-side; the UI only offers valid targets.
 * Cancellation is allowed from any pre-shipment state; post-shipment states follow the
 * delivery lifecycle and can end in DELIVERED, RETURNED or FAILED_DELIVERY. A delivered order can
 * still come back as a return, or have a delivery recorded by mistake undone (see isCorrection).
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  NEW: ["PENDING_CONFIRMATION", "CONFIRMED", "CANCELLED"],
  PENDING_CONFIRMATION: ["CONFIRMED", "CANCELLED", "NEW"],
  CONFIRMED: ["READY_FOR_SHIPMENT", "CANCELLED", "PENDING_CONFIRMATION"],
  CANCELLED: ["NEW"],
  READY_FOR_SHIPMENT: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "FAILED_DELIVERY"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "FAILED_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED", "RETURNED", "FAILED_DELIVERY", "IN_TRANSIT"],
  DELIVERED: ["RETURNED", "OUT_FOR_DELIVERY"],
  RETURNED: ["READY_FOR_SHIPMENT"],
  FAILED_DELIVERY: ["OUT_FOR_DELIVERY", "RETURNED", "CANCELLED"],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  return TRANSITIONS[from].includes(to);
}

/** Undoing a delivery recorded by mistake: needs the `orders:correct` permission and a reason. */
export function isCorrection(from: OrderStatus, to: OrderStatus): boolean {
  return from === "DELIVERED" && to === "OUT_FOR_DELIVERY";
}

export function nextStatuses(from: OrderStatus): OrderStatus[] {
  return TRANSITIONS[from];
}

/** Statuses an order may be created with. Later ones are only reached through the lifecycle. */
/** One colour per status, shared by the charts and their legends. */
export const ORDER_STATUS_COLORS: Record<OrderStatus, string> = {
  NEW: "#3b68f6",
  PENDING_CONFIRMATION: "#f59e0b",
  CONFIRMED: "#06b6d4",
  READY_FOR_SHIPMENT: "#6366f1",
  SHIPPED: "#8b5cf6",
  IN_TRANSIT: "#a855f7",
  OUT_FOR_DELIVERY: "#0ea5e9",
  DELIVERED: "#10b981",
  RETURNED: "#ef4444",
  FAILED_DELIVERY: "#f97316",
  CANCELLED: "#94a3b8",
};

export const CREATABLE_STATUSES: OrderStatus[] = ["NEW", "PENDING_CONFIRMATION", "CONFIRMED"];

/** An order can be edited until it leaves the warehouse. */
export function isEditable(status: OrderStatus): boolean {
  return status === "NEW" || status === "PENDING_CONFIRMATION" || status === "CONFIRMED" || status === "READY_FOR_SHIPMENT";
}

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as string[]).includes(value);
}

export function isConfirmationStatus(value: string): value is ConfirmationStatus {
  return Object.hasOwn(CONFIRMATION_META, value);
}

export const ORDER_SOURCE_LABELS: Record<OrderSource, string> = {
  MANUAL: "Saisie manuelle",
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  WHATSAPP: "WhatsApp",
  STORE: "Boutique en ligne",
  CSV_IMPORT: "Import CSV",
  API: "API",
};

export function isClosed(status: OrderStatus): boolean {
  return ORDER_STATUS_META[status].group !== "open";
}

/** Shipment status implied by an order status change (one-way projection). */
export function shipmentStatusForOrder(status: OrderStatus): ShipmentStatus | null {
  switch (status) {
    case "READY_FOR_SHIPMENT":
      return "CREATED";
    case "SHIPPED":
      return "PICKED_UP";
    case "IN_TRANSIT":
      return "IN_TRANSIT";
    case "OUT_FOR_DELIVERY":
      return "OUT_FOR_DELIVERY";
    case "DELIVERED":
      return "DELIVERED";
    case "RETURNED":
      return "RETURNED";
    case "FAILED_DELIVERY":
      return "FAILED";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return null;
  }
}

export const MOROCCAN_CITIES = [
  "Casablanca",
  "Rabat",
  "Marrakech",
  "Fès",
  "Tanger",
  "Agadir",
  "Meknès",
  "Oujda",
  "Kénitra",
  "Tétouan",
  "Salé",
  "Temara",
  "Safi",
  "Mohammedia",
  "Khouribga",
  "Béni Mellal",
  "El Jadida",
  "Nador",
  "Taza",
  "Settat",
  "Larache",
  "Khémisset",
  "Guelmim",
  "Berrechid",
  "Ouarzazate",
  "Essaouira",
  "Laâyoune",
  "Dakhla",
  "Errachidia",
  "Al Hoceïma",
];
