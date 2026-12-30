import { describe, it, expect } from "vitest";
import { encryptJson, decryptJson, maskSecret, sha256 } from "@/lib/crypto";

describe("credential encryption", () => {
  it("round-trips JSON objects", () => {
    const payload = { apiKey: "sk_live_1234567890", baseUrl: "https://carrier.example" };
    const cipher = encryptJson(payload);
    expect(cipher).toMatch(/^v1\./);
    expect(cipher).not.toContain("sk_live");
    expect(decryptJson(cipher)).toEqual(payload);
  });

  it("produces a different ciphertext each time (random IV)", () => {
    const a = encryptJson({ key: "value" });
    const b = encryptJson({ key: "value" });
    expect(a).not.toBe(b);
  });

  it("rejects tampered ciphertext (GCM tag)", () => {
    const cipher = encryptJson({ key: "value" });
    const parts = cipher.split(".");
    const tampered = [parts[0], parts[1], parts[2], parts[3].slice(0, -2) + "AA"].join(".");
    expect(() => decryptJson(tampered)).toThrow();
  });

  it("masks secrets keeping only the last 4 characters", () => {
    expect(maskSecret("sk_live_1234567890")).toBe("••••••••••••7890");
    expect(maskSecret("abc")).toBe("••••");
  });

  it("hashes deterministically", () => {
    expect(sha256("token")).toBe(sha256("token"));
    expect(sha256("token")).not.toBe(sha256("token2"));
    expect(sha256("token")).toMatch(/^[a-f0-9]{64}$/);
  });
});
