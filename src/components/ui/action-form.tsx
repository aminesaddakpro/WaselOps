"use client";

import * as React from "react";

/**
 * A form bound to a server action that keeps what was typed when validation fails. React resets the
 * fields of a plain `<form action>` after every submission, errors included. `action` is still set,
 * so the form also works before the page is interactive.
 */
export function ActionForm({
  action,
  ...props
}: Omit<React.ComponentProps<"form">, "action" | "onSubmit"> & { action: (formData: FormData) => void }) {
  const [, startTransition] = React.useTransition();
  return (
    <form
      {...props}
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => action(data));
      }}
    />
  );
}
