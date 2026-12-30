import { describe, it, expect } from "vitest";
import { rateLimit } from "@/lib/rate-limit";

describe("rate limiter", () => {
  it("allows requests under the limit and blocks beyond", () => {
    const key = `test-${Math.random()}`;
    for (let i = 0; i < 3; i++) {
      expect(rateLimit(key, 3, 60).ok).toBe(true);
    }
    const blocked = rateLimit(key, 3, 60);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("tracks remaining slots", () => {
    const key = `test-${Math.random()}`;
    expect(rateLimit(key, 5, 60).remaining).toBe(4);
    expect(rateLimit(key, 5, 60).remaining).toBe(3);
  });
});
