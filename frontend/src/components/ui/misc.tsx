import type { ComponentProps, ReactNode } from "react";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "warn" | "danger" }) {
  const tones = {
    neutral: "border-line-strong text-fg-muted",
    accent: "border-accent/40 bg-accent/10 text-accent",
    warn: "border-warn/40 bg-warn/10 text-warn",
    danger: "border-danger/40 bg-danger/10 text-danger",
  };
  return <span className={`inline-flex items-center rounded-control border px-2 py-0.5 text-xs ${tones[tone]}`}>{children}</span>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-panel border border-dashed border-line-strong px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-fg-muted">{children}</div>}
    </div>
  );
}

export function ErrorNote({ message }: { message?: string }) {
  if (!message) return null;
  return <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{message}</p>;
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <p role="status" className="py-12 text-center text-sm text-fg-muted">{label}</p>;
}

export function PageShell({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-2 max-w-2xl text-fg-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </main>
  );
}

const control = "rounded-control border border-line-strong bg-surface-1 px-3 text-sm outline-none transition-colors placeholder:text-fg-subtle focus:border-accent";

export function TextArea({ label, error, hint, id, ...p }: ComponentProps<"textarea"> & { label: string; error?: string; hint?: string }) {
  const i = id ?? p.name;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={i} className="text-sm font-medium">{label}</label>
      <textarea id={i} aria-invalid={error ? true : undefined} className={`${control} min-h-28 py-2 ${error ? "border-danger" : ""}`} {...p} />
      {error ? <p className="text-sm text-danger">{error}</p> : hint ? <p className="text-sm text-fg-subtle">{hint}</p> : null}
    </div>
  );
}

export function Select({ label, id, children, ...p }: ComponentProps<"select"> & { label: string }) {
  const i = id ?? p.name;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={i} className="text-sm font-medium">{label}</label>
      <select id={i} className={`${control} h-10`} {...p}>{children}</select>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button key={t.id} role="tab" type="button" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${value === t.id ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg"}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
