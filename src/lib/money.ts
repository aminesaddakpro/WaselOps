/**
 * Money helpers. All monetary values are integers in minor units (centimes for MAD).
 * Never use floating point for money in storage or business logic.
 *
 * Formatting is implemented by hand rather than with Intl.NumberFormat: ICU data differs
 * slightly between Node and browsers (space characters around currency codes), which causes
 * React hydration mismatches when the same value is rendered on the server and the client.
 */

export const DEFAULT_CURRENCY = "MAD";

const SYMBOLS: Record<string, string> = {
  MAD: "DH",
  EUR: "€",
  USD: "$",
};

function groupThousands(integerPart: string): string {
  return integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatMoney(
  minorUnits: number,
  currency: string = DEFAULT_CURRENCY,
  _locale = "fr-MA",
): string {
  const negative = minorUnits < 0;
  const abs = Math.abs(Math.round(minorUnits));
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;

  const decimals = cents === 0 ? "" : `,${String(cents).padStart(2, "0")}`;
  const body = `${groupThousands(String(whole))}${decimals}`;
  const symbol = SYMBOLS[currency] ?? currency;

  // French convention: "1 234,50 DH", with a no-break space so the currency never wraps alone.
  return `${negative ? "−" : ""}${body}\u00a0${symbol}`;
}

export function formatNumber(value: number, _locale = "fr-MA"): string {
  const negative = value < 0;
  const abs = Math.abs(value);
  const [whole, decimals] = abs.toString().split(".");
  const formatted = groupThousands(whole) + (decimals ? `,${decimals}` : "");
  return negative ? `−${formatted}` : formatted;
}

export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(digits).replace(".", ",")} %`;
}

/**
 * Parse an amount as people write it ("149", "149,50", "1 234,50 DH", "1.234,50") into minor units.
 * Returns null when it is not an amount, so the caller can report it.
 */
export function parseMoneyStrict(input: string): number | null {
  let s = input.replace(/\s/g, "").replace(/(dhs?|mad|eur|usd|€|\$)\.?$/i, "").replace("−", "-");
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    // Both present: the last one is the decimal mark, the other groups thousands.
    s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (/^-?[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, "");
  } else s = s.replace(",", ".");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Math.round(Number(s) * 100) : null;
}

/** Lenient variant for optional form fields: anything unreadable counts as zero. */
export function parseMoneyInput(input: string | number | null | undefined): number {
  if (input === null || input === undefined || input === "") return 0;
  if (typeof input === "number") return Math.round(input * 100);
  return parseMoneyStrict(input) ?? 0;
}

/** Convert minor units to a plain decimal string for form inputs. */
export function moneyToInput(minorUnits: number): string {
  return (minorUnits / 100).toFixed(2);
}

export const CURRENCIES = [
  { code: "MAD", label: "Dirham marocain (MAD)", symbol: "DH" },
  { code: "EUR", label: "Euro (EUR)", symbol: "€" },
  { code: "USD", label: "Dollar américain (USD)", symbol: "$" },
] as const;
