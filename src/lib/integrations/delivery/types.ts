import "server-only";
import type { ShipmentStatus } from "@prisma/client";

/**
 * DELIVERY PROVIDER ARCHITECTURE
 * ==============================
 * Every carrier integration implements DeliveryProviderAdapter. WaselOps never invents a real
 * carrier API: adapters that need credentials report `isConfigured() === false` until real
 * credentials are supplied, and the UI says so. The DEMO adapter produces simulated events and
 * is always labelled "Mode démo".
 *
 * To add a real carrier (e.g. a Moroccan provider with a documented API):
 *   1. Create a class implementing DeliveryProviderAdapter.
 *   2. Register it in registry.ts with a unique key.
 *   3. Seed a DeliveryProvider row with that key (scripts/seed or admin).
 *   4. Never hardcode endpoints or tokens: read them from the decrypted credentials object.
 */

export type ProviderCredentials = Record<string, string>;

export type CreateShipmentInput = {
  orderReference: string;
  customerName: string;
  customerPhone: string;
  city: string;
  address: string | null;
  codAmount: number; // centimes
  weightGrams?: number;
  notes?: string | null;
};

export type CreateShipmentResult = {
  trackingNumber: string;
  externalId: string | null;
  status: ShipmentStatus;
  /** Events the provider immediately reports back (pickup confirmation, etc.). */
  events: { status: ShipmentStatus; message: string; location?: string | null; occurredAt: Date }[];
  isDemo: boolean;
};

export type ProviderShipmentState = {
  status: ShipmentStatus;
  events: { status: ShipmentStatus; message: string; location?: string | null; occurredAt: Date }[];
  isDemo: boolean;
};

export type ProviderCapabilities = {
  createShipment: boolean;
  tracking: boolean;
  cancel: boolean;
  webhooks: boolean;
};

export interface DeliveryProviderAdapter {
  key: string;
  name: string;
  description: string;
  isDemo: boolean;
  capabilities: ProviderCapabilities;
  /** Which credential fields the settings page must collect. */
  credentialFields: { key: string; label: string; type: "text" | "password"; required: boolean }[];
  isConfigured(credentials?: ProviderCredentials | null): boolean;
  createShipment(input: CreateShipmentInput, credentials: ProviderCredentials | null): Promise<CreateShipmentResult>;
  getShipmentState(
    trackingNumber: string,
    credentials: ProviderCredentials | null,
    /** What WaselOps knows about the parcel; real carriers can ignore it. */
    context?: { createdAt: Date },
  ): Promise<ProviderShipmentState | null>;
  cancelShipment?(trackingNumber: string, credentials: ProviderCredentials | null): Promise<boolean>;
}

export class ProviderNotConfiguredError extends Error {
  code = "PROVIDER_NOT_CONFIGURED";
  constructor(providerName: string) {
    super(
      `${providerName} n'est pas configuré. Ajoutez vos identifiants API dans Paramètres → Livraison, ou utilisez le mode manuel / démo.`,
    );
  }
}

/**
 * Deterministic pseudo-random helpers for the demo provider, so the same tracking number
 * always yields the same simulated history.
 */
export function seededNumber(seed: string, max: number): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % max;
}

export function demoTrackingNumber(reference: string): string {
  const digits = seededNumber(reference, 900000) + 100000;
  return `DEMO-${digits}`;
}
