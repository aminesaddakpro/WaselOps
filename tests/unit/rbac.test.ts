import { describe, it, expect } from "vitest";
import { ROLE_PERMISSIONS, roleHasPermission, ASSIGNABLE_ROLES } from "@/lib/auth/rbac";
import type { Role } from "@prisma/client";

describe("RBAC", () => {
  it("gives the owner every permission", () => {
    for (const p of ["orders:read", "billing:manage", "team:manage", "finance:write"]) {
      expect(roleHasPermission("OWNER", p as never)).toBe(true);
    }
  });

  it("lets confirmation agents confirm but not manage billing", () => {
    expect(roleHasPermission("CONFIRMATION_AGENT", "orders:confirm")).toBe(true);
    expect(roleHasPermission("CONFIRMATION_AGENT", "orders:read")).toBe(true);
    expect(roleHasPermission("CONFIRMATION_AGENT", "billing:manage")).toBe(false);
    expect(roleHasPermission("CONFIRMATION_AGENT", "billing:read")).toBe(false);
    expect(roleHasPermission("CONFIRMATION_AGENT", "customers:write")).toBe(false);
    expect(roleHasPermission("CONFIRMATION_AGENT", "finance:read")).toBe(false);
  });

  it("lets financial analysts read reports but not modify orders", () => {
    expect(roleHasPermission("FINANCIAL_ANALYST", "finance:read")).toBe(true);
    expect(roleHasPermission("FINANCIAL_ANALYST", "finance:write")).toBe(true);
    expect(roleHasPermission("FINANCIAL_ANALYST", "orders:write")).toBe(false);
    expect(roleHasPermission("FINANCIAL_ANALYST", "delivery:configure")).toBe(false);
    expect(roleHasPermission("FINANCIAL_ANALYST", "team:manage")).toBe(false);
  });

  it("keeps billing management away from non-owners", () => {
    for (const role of ["ADMIN", "ORDER_MANAGER", "CONFIRMATION_AGENT", "FINANCIAL_ANALYST"] as Role[]) {
      expect(roleHasPermission(role, "billing:manage")).toBe(false);
    }
  });

  it("lets order managers run operations but not manage the team", () => {
    expect(roleHasPermission("ORDER_MANAGER", "orders:write")).toBe(true);
    expect(roleHasPermission("ORDER_MANAGER", "orders:delete")).toBe(true);
    expect(roleHasPermission("ORDER_MANAGER", "team:manage")).toBe(false);
  });

  it("lets only the owner and administrators undo a delivery", () => {
    expect(["OWNER", "ADMIN", "ORDER_MANAGER", "CONFIRMATION_AGENT", "FINANCIAL_ANALYST"].filter((r) => roleHasPermission(r as Role, "orders:correct"))).toEqual([
      "OWNER",
      "ADMIN",
    ]);
  });

  it("never assigns OWNER through the invitation flow", () => {
    expect(ASSIGNABLE_ROLES).not.toContain("OWNER");
  });

  it("has a defined permission set for every role", () => {
    for (const role of Object.keys(ROLE_PERMISSIONS) as Role[]) {
      expect(ROLE_PERMISSIONS[role].size).toBeGreaterThan(0);
    }
  });
});
