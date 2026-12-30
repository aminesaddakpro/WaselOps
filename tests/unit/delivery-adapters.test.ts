import { describe, it, expect } from "vitest";
import { DemoDeliveryAdapter, ManualDeliveryAdapter } from "@/lib/integrations/delivery/adapters";

describe("demo delivery provider", () => {
  const demo = new DemoDeliveryAdapter();

  it("is always configured and flagged as demo", () => {
    expect(demo.isDemo).toBe(true);
    expect(demo.isConfigured(null)).toBe(true);
  });

  it("creates a deterministic shipment with a tracking number", async () => {
    const a = await demo.createShipment({
      orderReference: "WS-2026-00001",
      customerName: "Fatima",
      customerPhone: "0612345678",
      city: "Casablanca",
      address: null,
      codAmount: 34900,
    });
    expect(a.trackingNumber).toMatch(/^DEMO-\d{6}$/);
    expect(a.status).toBe("CREATED");
    expect(a.isDemo).toBe(true);
    expect(a.events.length).toBeGreaterThan(0);

    const b = await demo.createShipment({
      orderReference: "WS-2026-00001",
      customerName: "x",
      customerPhone: "x",
      city: "x",
      address: null,
      codAmount: 0,
    });
    expect(b.trackingNumber).toBe(a.trackingNumber);
  });

  it("returns null state for foreign tracking numbers", async () => {
    expect(await demo.getShipmentState("OTHER-123456")).toBeNull();
  });

  it("returns a progressive event history for demo numbers", async () => {
    const created = await demo.createShipment({
      orderReference: "WS-2026-00002",
      customerName: "x",
      customerPhone: "x",
      city: "x",
      address: null,
      codAmount: 0,
    });
    const state = await demo.getShipmentState(created.trackingNumber);
    expect(state).not.toBeNull();
    expect(["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"]).toContain(state!.status);
    expect(state!.events.length).toBeGreaterThan(0);
    expect(state!.isDemo).toBe(true);
  });
});

describe("manual delivery provider", () => {
  const manual = new ManualDeliveryAdapter();

  it("needs no credentials", () => {
    expect(manual.isDemo).toBe(false);
    expect(manual.isConfigured(null)).toBe(true);
  });

  it("creates a pending shipment without a tracking number", async () => {
    const result = await manual.createShipment({
      orderReference: "WS-2026-00003",
      customerName: "x",
      customerPhone: "x",
      city: "x",
      address: null,
      codAmount: 100,
    });
    expect(result.trackingNumber).toBe("");
    expect(result.status).toBe("PENDING");
    expect(result.isDemo).toBe(false);
  });

  it("offers no automatic tracking", async () => {
    expect(manual.capabilities.tracking).toBe(false);
    expect(await manual.getShipmentState("anything")).toBeNull();
  });
});
