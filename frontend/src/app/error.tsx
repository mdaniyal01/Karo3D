"use client";

import { Button, LinkButton } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-[1280px] flex-col items-center justify-center px-4 py-20 text-center sm:px-6">
      <p className="font-mono text-sm text-danger">SOMETHING WENT WRONG</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">This page hit a problem</h1>
      <p className="mt-4 max-w-md text-fg-muted">It is not your fault. Try again, and if it keeps happening, tell us what you were doing.</p>
      <div className="mt-8 flex gap-3"><Button onClick={reset}>Try again</Button><LinkButton href="/" variant="secondary">Back to home</LinkButton></div>
    </main>
  );
}
