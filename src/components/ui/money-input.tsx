"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { moneyToInput, parseMoneyStrict } from "@/lib/money";

const display = (value: number) => (value ? moneyToInput(value).replace(".", ",") : "");

/**
 * Amount field: accepts "149", "149,50" or "1 234,50 DH" and reports centimes. The text stays as
 * typed until the field loses focus.
 */
export function MoneyInput({
  value,
  onValueChange,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: number;
  onValueChange: (centimes: number) => void;
}) {
  const [text, setText] = React.useState(() => display(value));
  const [known, setKnown] = React.useState(value);
  // The value changed from outside (a product was picked): show it.
  if (value !== known) {
    setKnown(value);
    setText(display(value));
  }
  const parsed = text.trim() === "" ? 0 : parseMoneyStrict(text);

  return (
    <Input
      placeholder="0"
      {...props}
      inputMode="decimal"
      autoComplete="off"
      value={text}
      invalid={props.invalid || parsed === null || parsed < 0}
      onChange={(e) => {
        setText(e.target.value);
        const next = Math.max(0, parseMoneyStrict(e.target.value) ?? 0);
        setKnown(next);
        onValueChange(next);
      }}
      onBlur={() => {
        if (parsed !== null && parsed >= 0) setText(display(parsed));
      }}
    />
  );
}
