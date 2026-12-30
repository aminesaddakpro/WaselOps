import { describe, it, expect } from "vitest";
import { formatMoney, parseMoneyInput, formatPercent } from "@/lib/money";
import { addDays, businessDayEnd, businessDayKey, businessDayStart, formatDate, formatDateTime, initials, slugify, startOfDay } from "@/lib/utils";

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
    expect(formatDate(justBeforeMidnightUtc)).toBe("01\u00a0déc.\u00a02026");
  });

  it("includes time when asked", () => {
    const d = new Date("2026-12-01T09:05:00Z");
    expect(formatDateTime(d)).toBe("01\u00a0déc.\u00a02026 · 09:05");
  });

  it("follows the Moroccan clock: UTC+1 until 20 September 2026, GMT during Ramadan and since", () => {
    const at = (iso: string) => formatDateTime(new Date(iso)).slice(-5);
    expect(at("2026-02-14T12:00:00Z")).toBe("13:00");
    expect(at("2026-02-25T12:00:00Z")).toBe("12:00"); // Ramadan
    expect(at("2026-07-01T12:00:00Z")).toBe("13:00");
    expect(at("2026-09-20T00:59:00Z")).toBe("01:59");
    expect(at("2026-09-20T01:00:00Z")).toBe("01:00");
    expect(at("2027-07-01T12:00:00Z")).toBe("12:00");
  });

  it("cuts business days at midnight in Casablanca, on both sides of a clock change", () => {
    expect(businessDayKey(new Date("2026-12-30T23:30:00Z"))).toBe("2026-12-30");
    expect(businessDayKey(new Date("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
    expect(businessDayStart("2026-12-30")?.toISOString()).toBe("2026-12-30T00:00:00.000Z");
    expect(businessDayStart("2026-07-01")?.toISOString()).toBe("2026-06-30T23:00:00.000Z");
    // 20 September 2026 lasted 25 hours.
    expect(businessDayStart("2026-09-20")?.toISOString()).toBe("2026-09-19T23:00:00.000Z");
    expect(businessDayEnd("2026-09-20")?.toISOString()).toBe("2026-09-20T23:59:59.999Z");
    expect(businessDayEnd("2026-02-30")).toBeNull();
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
