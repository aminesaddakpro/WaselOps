import { describe, it, expect } from "vitest";
import { canTransition, isCorrection, nextStatuses, ORDER_STATUS_META, shipmentStatusForOrder } from "@/lib/domain/order-status";

describe("order status transitions", () => {
  it("allows the confirmation flow", () => {
    expect(canTransition("NEW", "PENDING_CONFIRMATION")).toBe(true);
    expect(canTransition("PENDING_CONFIRMATION", "CONFIRMED")).toBe(true);
    expect(canTransition("CONFIRMED", "READY_FOR_SHIPMENT")).toBe(true);
    expect(canTransition("READY_FOR_SHIPMENT", "SHIPPED")).toBe(true);
  });

  it("allows the delivery lifecycle", () => {
    expect(canTransition("SHIPPED", "IN_TRANSIT")).toBe(true);
    expect(canTransition("IN_TRANSIT", "OUT_FOR_DELIVERY")).toBe(true);
    expect(canTransition("OUT_FOR_DELIVERY", "DELIVERED")).toBe(true);
    expect(canTransition("OUT_FOR_DELIVERY", "RETURNED")).toBe(true);
    expect(canTransition("OUT_FOR_DELIVERY", "FAILED_DELIVERY")).toBe(true);
  });

  it("blocks skipping the lifecycle", () => {
    expect(canTransition("NEW", "DELIVERED")).toBe(false);
    expect(canTransition("NEW", "SHIPPED")).toBe(false);
    expect(canTransition("CONFIRMED", "DELIVERED")).toBe(false);
    expect(canTransition("DELIVERED", "NEW")).toBe(false);
  });

  it("blocks same-state transitions", () => {
    for (const status of Object.keys(ORDER_STATUS_META) as (keyof typeof ORDER_STATUS_META)[]) {
      expect(canTransition(status, status)).toBe(false);
    }
  });

  it("allows cancellation before shipment only", () => {
    expect(canTransition("NEW", "CANCELLED")).toBe(true);
    expect(canTransition("PENDING_CONFIRMATION", "CANCELLED")).toBe(true);
    expect(canTransition("CONFIRMED", "CANCELLED")).toBe(true);
    expect(canTransition("READY_FOR_SHIPMENT", "CANCELLED")).toBe(true);
    expect(canTransition("SHIPPED", "CANCELLED")).toBe(false);
    expect(canTransition("IN_TRANSIT", "CANCELLED")).toBe(false);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
  });

  it("returns a closed set of next statuses", () => {
    expect(nextStatuses("DELIVERED")).toEqual(["RETURNED", "OUT_FOR_DELIVERY"]);
    expect(isCorrection("DELIVERED", "OUT_FOR_DELIVERY")).toBe(true);
    expect(isCorrection("DELIVERED", "RETURNED")).toBe(false);
    expect(nextStatuses("OUT_FOR_DELIVERY").sort()).toEqual(
      ["DELIVERED", "RETURNED", "FAILED_DELIVERY", "IN_TRANSIT"].sort(),
    );
  });

  it("projects shipment statuses for terminal states", () => {
    expect(shipmentStatusForOrder("DELIVERED")).toBe("DELIVERED");
    expect(shipmentStatusForOrder("RETURNED")).toBe("RETURNED");
    expect(shipmentStatusForOrder("FAILED_DELIVERY")).toBe("FAILED");
    expect(shipmentStatusForOrder("NEW")).toBeNull();
  });
});
