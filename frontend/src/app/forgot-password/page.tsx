"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ErrorNote } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError(undefined);
    try { await api("/auth/forgot", { method: "POST", body: { email: String(new FormData(e.currentTarget).get("email") ?? "") } }); setSent(true); }
    catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  }

  return (
    <main className="mx-auto flex max-w-[1280px] justify-center px-4 py-16 sm:px-6">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
        {sent ? (
          <p role="status" className="mt-6 text-sm leading-relaxed text-fg-muted">If an account exists for that email, a reset link is on its way. It works for one hour. If nothing arrives, contact us and we can send you a link directly.</p>
        ) : (
          <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <ErrorNote message={error} />
            <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button>
          </form>
        )}
        <p className="mt-6 text-sm text-fg-muted"><Link href="/login" className="underline underline-offset-4 hover:text-accent">Back to sign in</Link></p>
      </div>
    </main>
  );
}
