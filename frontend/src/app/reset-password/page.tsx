"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ErrorNote, Loading } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";

function Inner() {
  const token = useSearchParams().get("token") ?? "";
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) { setError("The two passwords do not match."); return; }
    setBusy(true); setError(undefined);
    try { await api("/auth/reset", { method: "POST", body: { token, password: String(f.get("password")) } }); setDone(true); }
    catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  }

  return (
    <main className="mx-auto flex max-w-[1280px] justify-center px-4 py-16 sm:px-6">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
        {done ? (
          <div className="mt-6 space-y-4"><p role="status" className="text-sm text-fg-muted">Your password has been changed. You were signed out everywhere.</p><LinkButton href="/login">Sign in</LinkButton></div>
        ) : !token ? (
          <p className="mt-6 text-sm text-fg-muted">This link is incomplete. <Link href="/forgot-password" className="underline underline-offset-4 hover:text-accent">Ask for a new one</Link>.</p>
        ) : (
          <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
            <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." />
            <Field label="Repeat the password" name="confirm" type="password" autoComplete="new-password" required />
            <ErrorNote message={error} />
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Change password"}</Button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<Loading />}><Inner /></Suspense>;
}
