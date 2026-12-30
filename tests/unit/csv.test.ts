import { describe, it, expect } from "vitest";
import { parseCsv, splitCsvLine } from "@/lib/csv";

describe("CSV parsing", () => {
  it("splits simple lines with commas and semicolons", () => {
    expect(splitCsvLine("a,b,c")).toEqual(["a", "b", "c"]);
    expect(splitCsvLine("a;b;c")).toEqual(["a", "b", "c"]);
  });

  it("handles quoted cells with separators and escaped quotes", () => {
    expect(splitCsvLine('"Casablanca, Maârif","12 ""Rue"""')).toEqual(["Casablanca, Maârif", '12 "Rue"']);
  });

  it("maps French and English headers", () => {
    const result = parseCsv("nom,telephone,ville,produit\nFatima,0612,Casablanca,Montre");
    expect(result.missing).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].cells.customerName).toBe("Fatima");
    expect(result.rows[0].cells.city).toBe("Casablanca");
  });

  it("reports missing required columns", () => {
    const result = parseCsv("nom,ville\nFatima,Casablanca");
    expect(result.missing).toContain("customerPhone");
    expect(result.missing).toContain("productName");
  });

  it("skips empty lines and numbers rows by their data position", () => {
    const result = parseCsv("nom,telephone,ville,produit\n\nFatima,0612,Casa,Montre");
    expect(result.rows).toHaveLength(1);
    // Empty lines are removed before row numbering, so this is the first data row.
    expect(result.rows[0].line).toBe(2);
  });

  it("strips a UTF-8 BOM", () => {
    const result = parseCsv("﻿nom,telephone,ville,produit\nFatima,0612,Casa,Montre");
    expect(result.missing).toEqual([]);
  });
});
