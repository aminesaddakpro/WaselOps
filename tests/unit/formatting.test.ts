import { describe, it, expect } from "vitest";
import { formatMoney, parseMoneyInput, formatPercent } from "@/lib/money";
import { formatDate, formatDateTime, slugify, initials, addDays, startOfDay } from "@/lib/utils";

describe("money formatting", () => {
  it("formats whole dirhams without decimals", () => {
    expect(formatMoney(34900)).toBe("349\u00a0DH");
  });

  it("formats cents with French decimal comma", () => {
    expect(formatMoney(34950)).toBe("349,50\u00a0DH");
  });

  it("groups thousands with a narrow no-break space", () => {
    // U+202F: French thousands separator, as produced by our formatter.
    expect(formatMoney(1234567)).toBe("12 345,67\u00a0DH");
  });

  it("handles negative amounts", () => {
    expect(formatMoney(-2500)).toBe("−25\u00a0DH");
  });

  it("parses French and English decimal inputs", () => {
    expect(parseMoneyInput("149")).toBe(14900);
    expect(parseMoneyInput("149,50")).toBe(14950);
    expect(parseMoneyInput("149.50")).toBe(14950);
    expect(parseMoneyInput("1 234,56")).toBe(123456);
    expect(parseMoneyInput(149.5)).toBe(14950);
    expect(parseMoneyInput("")).toBe(0);
    expect(parseMoneyInput("abc")).toBe(0);
  });
});

describe("percent formatting", () => {
  it("uses French comma and space", () => {
    expect(formatPercent(68.42)).toBe("68,4 %");
    expect(formatPercent(0)).toBe("0,0 %");
  });
  it("returns a dash for non-finite values", () => {
    expect(formatPercent(Number.NaN)).toBe("—");
  });
});

describe("date formatting", () => {
  it("formats in Casablanca time regardless of the runtime zone", () => {
    const utcNoon = new Date("2026-12-01T12:00:00Z");
    expect(formatDate(utcNoon)).toBe("01\u00a0déc.\u00a02026");
    const justBeforeMidnightUtc = new Date("2026-12-01T23:30:00Z");
    expect(formatDate(justBeforeMidnightUtc)).toBe("02\u00a0déc.\u00a02026");
  });

  it("includes time when asked", () => {
    const d = new Date("2026-12-01T09:05:00Z");
    expect(formatDateTime(d)).toBe("01\u00a0déc.\u00a02026 · 10:05");
  });

  it("returns a dash for invalid dates", () => {
    expect(formatDate(new Date("not a date"))).toBe("—");
  });
});

describe("misc utils", () => {
  it("slugifies accented business names", () => {
    expect(slugify("Dar Zahra Boutique")).toBe("dar-zahra-boutique");
    expect(slugify("Élégance & Style")).toBe("elegance-style");
  });

  it("extracts the first two name initials", () => {
    expect(initials("Yassine Amrani")).toBe("YA");
    expect(initials("Salma Bennani")).toBe("SB");
    expect(initials("Salma")).toBe("S");
  });

  it("adds whole days and returns local midnight", () => {
    const d = new Date(2026, 11, 1, 15, 30, 0);
    const start = startOfDay(d);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);
    expect(addDays(d, 7).getDate()).toBe(8);
  });
});
