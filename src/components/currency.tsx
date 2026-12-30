"use client";

import * as React from "react";
import { DEFAULT_CURRENCY, formatMoney } from "@/lib/money";

const CurrencyContext = React.createContext<string>(DEFAULT_CURRENCY);

/** Makes the shop's currency available to every client component of the dashboard. */
export function CurrencyProvider({ currency, children }: { currency: string; children: React.ReactNode }) {
  return <CurrencyContext value={currency}>{children}</CurrencyContext>;
}

export function useCurrency(): string {
  return React.use(CurrencyContext);
}

/** Format centimes in the shop's currency. */
export function useMoney(): (minorUnits: number) => string {
  const currency = useCurrency();
  return React.useCallback((v) => formatMoney(v, currency), [currency]);
}
