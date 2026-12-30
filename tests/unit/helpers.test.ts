import { describe, expect, it } from "vitest";
import { csvCell, parseCsv } from "@/lib/csv";
import { customerRisk } from "@/lib/domain/risk";
import { addMonths, currentPeriod } from "@/lib/domain/usage";
import { parseMoneyStrict } from "@/lib/money";
import { normalizePhone, toE164 } from "@/lib/phone";

describe("phone numbers", () => {
  it.each([
    ["06 12 34 56 78", "0612345678"],
    ["+212612345678", "0612345678"],
    ["+212 (0)6 12 34 56 78", "0612345678"],
    ["00212612345678", "0612345678"],
    ["612345678", "0612345678"],
    ["+33 6 12 34 56 78", "+33612345678"],
  ])("normalises %s", (input, expected) => expect(normalizePhone(input)).toBe(expected));

  it("only gives a dialable number when there is one", () => {
    expect(toE164("0612345678")).toBe("+212612345678");
    expect(toE164("1234")).toBeNull();
  });
});

describe("amounts", () => {
  it.each([
    ["149", 14900],
    ["149,50", 14950],
    ["1 234,50 DH", 123450],
    ["1.234,50", 123450],
    ["1,234.50", 123450],
    ["1.500", 150000],
    ["0.5", 50],
    ["-20", -2000],
  ])("reads %s", (input, expected) => expect(parseMoneyStrict(input)).toBe(expected));

  it.each(["", "abc", "12abc", "1,2,3"])("refuses %j", (input) => expect(parseMoneyStrict(input)).toBeNull());
});

describe("CSV", () => {
  it("keeps decimals and line breaks inside their cell", () => {
    const { rows } = parseCsv('nom;tel;ville;produit;prix;note\nSara;06;Rabat;Sac;149,50;"ligne 1\nligne 2"');
    expect(rows).toHaveLength(1);
    expect(rows[0].cells).toMatchObject({ unitPrice: "149,50", notes: "ligne 1\nligne 2" });
  });

  it("neutralises spreadsheet formulas but not numbers", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("\"'=HYPERLINK(1)\"");
    expect(csvCell("+212612345678")).toBe("\"'+212612345678\"");
    expect(csvCell("-12.50")).toBe('"-12.50"');
  });
});

describe("quota period", () => {
  const at = (s: string) => new Date(`${s}T00:00:00Z`);

  it("clamps to the end of short months", () => {
    expect(addMonths(at("2026-01-31"), 1)).toEqual(at("2026-02-28"));
  });

  it("renews every month, also for a subscription started long ago", () => {
    expect(currentPeriod({ currentPeriodStart: at("2025-11-15") }, at("2026-03-10"))).toEqual({ start: at("2026-02-15"), end: at("2026-03-15") });
    expect(currentPeriod({ currentPeriodStart: at("2026-01-31") }, at("2026-03-01"))).toEqual({ start: at("2026-02-28"), end: at("2026-03-31") });
  });
});

describe("customer risk", () => {
  it("needs a real pattern before calling a customer risky", () => {
    const level = (delivered: number, returned: number, isBlacklisted = false) => customerRisk({ delivered, returned, isBlacklisted }).level;
    expect(level(0, 0)).toBe("new");
    expect(level(0, 1)).toBe("medium");
    expect(level(1, 2)).toBe("high");
    expect(level(5, 1)).toBe("good");
    expect(level(9, 0, true)).toBe("high");
  });
});
