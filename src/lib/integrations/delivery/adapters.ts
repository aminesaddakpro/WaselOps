import "server-only";
import type {
  CreateShipmentInput,
  CreateShipmentResult,
  DeliveryProviderAdapter,
  ProviderCredentials,
  ProviderShipmentState,
} from "./types";
import { ProviderNotConfiguredError } from "./types";
import { demoTrackingNumber, seededNumber } from "./types";

/**
 * Demo delivery provider. Simulates a carrier so the whole shipment lifecycle can be
 * exercised without credentials. Every shipment created through it is flagged isDemo and the
 * UI labels it "Mode démo". It never contacts an external service.
 */
export class DemoDeliveryAdapter implements DeliveryProviderAdapter {
  key = "DEMO";
  name = "WaselOps Demo Express";
  description =
    "Transporteur simulé pour tester le cycle complet de livraison (création, transit, livraison, retour). Aucune donnée ne quitte WaselOps.";
  isDemo = true;
  capabilities = { createShipment: true, tracking: true, cancel: true, webhooks: false };
  credentialFields = [];

  isConfigured(_credentials?: ProviderCredentials | null): boolean {
    return true;
  }

  async createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult> {
    const trackingNumber = demoTrackingNumber(input.orderReference);
    const now = new Date();
    return {
      trackingNumber,
      externalId: `demo_${seededNumber(input.orderReference, 1_000_000)}`,
      status: "CREATED",
      events: [
        {
          status: "CREATED",
          message: `Colis enregistré chez ${this.name} (mode démo)`,
          location: "Casablanca",
          occurredAt: now,
        },
      ],
      isDemo: true,
    };
  }

  /**
   * The simulated parcel advances one stage per minute after its creation, so the whole journey can
   * be watched in a demo. It stops at "out for delivery": the outcome is the seller's to record.
   */
  async getShipmentState(
    trackingNumber: string,
    _credentials?: ProviderCredentials | null,
    context?: { createdAt: Date },
  ): Promise<ProviderShipmentState | null> {
    if (!trackingNumber.startsWith("DEMO-")) return null;
    const createdAt = context?.createdAt.getTime() ?? Date.now() - seededNumber(trackingNumber, 5) * 60_000;
    const elapsedMinutes = (Date.now() - createdAt) / 60_000;

    const stages: { status: ProviderShipmentState["status"]; message: string; location: string; minute: number }[] = [
      { status: "CREATED", message: `Colis enregistré chez ${this.name} (mode démo)`, location: "Casablanca", minute: 0 },
      { status: "PICKED_UP", message: "Colis ramassé par le transporteur (démo)", location: "Casablanca", minute: 1 },
      { status: "IN_TRANSIT", message: "Colis en transit vers la ville de livraison (démo)", location: "Rabat", minute: 2 },
      { status: "OUT_FOR_DELIVERY", message: "Colis en cours de livraison (démo)", location: "Rabat", minute: 3 },
    ];
    const reached = stages.filter((s) => s.minute <= elapsedMinutes);
    if (reached.length === 0) reached.push(stages[0]);
    return {
      status: reached[reached.length - 1].status,
      events: reached
        .map((s) => ({
          status: s.status,
          message: s.message,
          location: s.location,
          occurredAt: new Date(createdAt + s.minute * 60_000),
        }))
        .reverse(),
      isDemo: true,
    };
  }

  async cancelShipment(): Promise<boolean> {
    return true;
  }
}

/**
 * Manual provider: no API. The merchant creates shipments themselves and updates tracking
 * manually from the order page. This is a first-class mode, not a failure state.
 */
export class ManualDeliveryAdapter implements DeliveryProviderAdapter {
  key = "MANUAL";
  name = "Livraison manuelle";
  description =
    "Vous gérez l'expédition vous-même (transporteur local, remise en main propre). Saisissez le numéro de suivi et mettez à jour les statuts depuis la commande.";
  isDemo = false;
  capabilities = { createShipment: true, tracking: false, cancel: true, webhooks: false };
  credentialFields = [];

  isConfigured(_credentials?: ProviderCredentials | null): boolean {
    return true;
  }

  async createShipment(_input: CreateShipmentInput): Promise<CreateShipmentResult> {
    return {
      trackingNumber: "",
      externalId: null,
      status: "PENDING",
      events: [
        {
          status: "PENDING",
          message: "Expédition manuelle : en attente du numéro de suivi",
          occurredAt: new Date(),
        },
      ],
      isDemo: false,
    };
  }

  async getShipmentState(_trackingNumber: string): Promise<ProviderShipmentState | null> {
    return null;
  }

  async cancelShipment(): Promise<boolean> {
    return true;
  }
}

/**
 * Template for a real HTTP carrier integration. Kept as a concrete, compiling example of how a
 * provider with credentials plugs in. It refuses to operate until credentials are supplied and
 * its endpoints are intentionally placeholders — never invent a real carrier's API.
 */
export class HttpCarrierAdapter implements DeliveryProviderAdapter {
  key = "HTTP_CARRIER";
  name = "Transporteur HTTP (modèle d'intégration)";
  description =
    "Modèle d'intégration pour un transporteur disposant d'une API HTTP documentée. Renseignez l'URL de base et la clé API fournies par le transporteur.";
  isDemo = false;
  capabilities = { createShipment: true, tracking: true, cancel: true, webhooks: true };
  credentialFields = [
    { key: "baseUrl", label: "URL de base de l'API", type: "text" as const, required: true },
    { key: "apiKey", label: "Clé API", type: "password" as const, required: true },
  ];

  isConfigured(credentials: ProviderCredentials | null): boolean {
    return Boolean(credentials?.baseUrl && credentials?.apiKey);
  }

  async createShipment(
    input: CreateShipmentInput,
    credentials: ProviderCredentials | null,
  ): Promise<CreateShipmentResult> {
    void input;
    if (!this.isConfigured(credentials)) {
      throw new ProviderNotConfiguredError(this.name);
    }
    // A real implementation performs:
    //   POST `${credentials.baseUrl}/shipments` with the carrier's documented payload.
    // It is deliberately not implemented here because no carrier contract exists yet.
    throw new Error(
      "L'intégration HTTP n'est pas encore implémentée : aucun contrat API réel n'est configuré. Utilisez le mode démo ou manuel.",
    );
  }

  async getShipmentState(): Promise<ProviderShipmentState | null> {
    return null;
  }
}
