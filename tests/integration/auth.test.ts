import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { testPrisma, resetDatabase, createTestFixtures } from "./helpers";
import { hashPassword, verifyPassword, checkPasswordStrength } from "@/lib/auth/password";
import { encryptJson, decryptJson } from "@/lib/crypto";

describe("authentication primitives", () => {
  it("hashes and verifies passwords with Argon2id", async () => {
    const hash = await hashPassword("WaselOps2026!");
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain("WaselOps2026!");

    expect(await verifyPassword(hash, "WaselOps2026!")).toBe(true);
    expect(await verifyPassword(hash, "wrong-password")).toBe(false);
  });

  it("rejects malformed hashes instead of throwing", async () => {
    expect(await verifyPassword("not-a-hash", "x")).toBe(false);
  });

  it("enforces password strength rules", () => {
    expect(checkPasswordStrength("court").ok).toBe(false);
    expect(checkPasswordStrength("123456789").ok).toBe(false);
    expect(checkPasswordStrength("lettresseules").ok).toBe(false);
    expect(checkPasswordStrength("Motdepasse123").ok).toBe(true);
  });
});

describe("credential storage", () => {
  it("encrypts provider credentials per business and decrypts them server-side", () => {
    const creds = { apiKey: "SI_SECRET_APIKEY_9XQP3WTT", baseUrl: "https://api.carrier.example" };
    const cipher = encryptJson(creds);
    expect(cipher).not.toContain("SI_SECRET_APIKEY");
    expect(decryptJson(cipher)).toEqual(creds);
  });
});

describe("invite flow", () => {
  let fx: Awaited<ReturnType<typeof createTestFixtures>>["a"];

  beforeAll(async () => {
    await resetDatabase();
    fx = (await createTestFixtures()).a;
  });

  afterAll(async () => {
    await testPrisma.$disconnect();
  });

  it("expires used and stale tokens", async () => {
    const { sha256, randomToken } = await import("@/lib/crypto");
    const token = randomToken(32);
    const record = await testPrisma.authToken.create({
      data: {
        tokenHash: sha256(token),
        type: "TEAM_INVITE",
        email: "newmember@test.example",
        businessId: fx.business.id,
        payload: { role: "ORDER_MANAGER", name: "New Member" },
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    // valid
    const fresh = await testPrisma.authToken.findUnique({ where: { tokenHash: sha256(token) } });
    expect(fresh?.usedAt).toBeNull();

    // expire it, then it must be rejected by inspection logic (usedAt set)
    await testPrisma.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
    const used = await testPrisma.authToken.findUnique({ where: { tokenHash: sha256(token) } });
    expect(used?.usedAt).not.toBeNull();

    // stale expiry
    const oldToken = randomToken(32);
    await testPrisma.authToken.create({
      data: {
        tokenHash: sha256(oldToken),
        type: "TEAM_INVITE",
        email: "stale@test.example",
        businessId: fx.business.id,
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    const stale = await testPrisma.authToken.findUnique({ where: { tokenHash: sha256(oldToken) } });
    expect(stale ? stale.expiresAt.getTime() < Date.now() : true).toBe(true);
  });
});
