import "server-only";
import { DemoDeliveryAdapter, HttpCarrierAdapter, ManualDeliveryAdapter } from "./adapters";
import type { DeliveryProviderAdapter } from "./types";

const adapters: DeliveryProviderAdapter[] = [
  new DemoDeliveryAdapter(),
  new ManualDeliveryAdapter(),
  new HttpCarrierAdapter(),
];

const byKey = new Map(adapters.map((a) => [a.key, a]));

export function getAdapter(key: string): DeliveryProviderAdapter | null {
  return byKey.get(key) ?? null;
}

export function listAdapters(): DeliveryProviderAdapter[] {
  return adapters;
}

export function adapterCatalog() {
  return adapters.map((a) => ({
    key: a.key,
    name: a.name,
    description: a.description,
    isDemo: a.isDemo,
    capabilities: a.capabilities,
    credentialFields: a.credentialFields,
  }));
}
