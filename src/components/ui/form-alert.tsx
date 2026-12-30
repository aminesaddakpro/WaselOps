/** Outcome of a form submission, shown above its fields. Renders nothing without a message. */
export function FormAlert({ state }: { state: { ok: boolean; message?: string } }) {
  if (!state.message) return null;
  return (
    <div
      role={state.ok ? "status" : "alert"}
      className={`rounded-[10px] border px-3.5 py-2.5 text-[13px] ${
        state.ok ? "border-success-100 bg-success-50 text-success-700" : "border-danger-100 bg-danger-50 text-danger-700"
      }`}
    >
      {state.message}
    </div>
  );
}
