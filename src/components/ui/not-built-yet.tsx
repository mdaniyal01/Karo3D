import { LinkButton } from "@/components/ui/button";

type Props = {
  title: string;
  description: string;
  /** Development phase from docs/ROADMAP in which this page gets built. */
  phase: string;
};

/** Honest placeholder for routes that exist in navigation but are not implemented yet. */
export function NotBuiltYet({ title, description, phase }: Props) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-[1280px] flex-col justify-center px-4 py-16 sm:px-6">
      <p className="mb-3 w-fit rounded-control border border-line-strong px-2 py-1 text-xs text-fg-muted">
        Not built yet · {phase}
      </p>
      <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-4 max-w-xl text-fg-muted">{description}</p>
      <div className="mt-8">
        <LinkButton href="/" variant="secondary">Back to home</LinkButton>
      </div>
    </main>
  );
}
