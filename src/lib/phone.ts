/**
 * Phone helpers. Moroccan sellers receive the same number written five ways
 * (06 12 34 56 78, +212612345678, 00212 6…, 212-612…, 612345678); without one canonical form the
 * same person becomes several customers and their return history is lost.
 */

/** Canonical storage form: "0612345678" for Moroccan numbers, "+<digits>" for foreign ones. */
export function normalizePhone(input: string): string {
  const trimmed = input.trim();
  const international = /^\s*(\+|00)/.test(trimmed);
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("00")) digits = digits.slice(2);

  // +212 (0)6 12 34 56 78 is a common way to write it: drop the redundant zero.
  const local = digits.match(/^212(0?)([5-8]\d{8})$/);
  if (local) return `0${local[2]}`;
  if (international) return `+${digits}`;
  if (/^[5-8]\d{8}$/.test(digits)) return `0${digits}`;
  return digits;
}

/** Every spelling a number may already have in the database (rows saved before normalisation). */
export function phoneVariants(input: string): string[] {
  const canonical = normalizePhone(input);
  const variants = new Set([canonical, input.trim()]);
  if (/^0[5-8]\d{8}$/.test(canonical)) {
    const rest = canonical.slice(1);
    for (const v of [`+212${rest}`, `212${rest}`, `00212${rest}`, rest]) variants.add(v);
    const pairs = canonical.match(/\d{2}/g)!;
    variants.add(pairs.join(" "));
    variants.add(pairs.join("-"));
    variants.add(pairs.join("."));
  }
  return [...variants].filter(Boolean);
}

/** E.164 form for messaging providers and wa.me links. Null when the number cannot be dialled. */
export function toE164(input: string): string | null {
  const n = normalizePhone(input);
  if (/^0[5-8]\d{8}$/.test(n)) return `+212${n.slice(1)}`;
  if (/^\+\d{8,15}$/.test(n)) return n;
  return null;
}
