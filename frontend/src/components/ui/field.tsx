import type { ComponentProps } from "react";

type Props = ComponentProps<"input"> & { label: string; hint?: string; error?: string };

export function Field({ label, hint, error, id, ...props }: Props) {
  const inputId = id ?? props.name;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium">{label}</label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
        className={`h-10 rounded-control border bg-surface-1 px-3 text-sm outline-none transition-colors placeholder:text-fg-subtle focus:border-accent ${
          error ? "border-danger" : "border-line-strong"
        }`}
        {...props}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-danger">{error}</p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-fg-subtle">{hint}</p>
      ) : null}
    </div>
  );
}
