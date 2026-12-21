"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ApiError } from "@/lib/api";
import { AuthVisual } from "./auth-visual";
import { useAuth } from "./auth-provider";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const { user, login, signup } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const isSignup = mode === "signup";

  useEffect(() => {
    if (user) router.replace("/studio");
  }, [user, router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    setPending(true);
    setError(null);
    try {
      if (isSignup) await signup(email, String(form.get("username") ?? ""), password);
      else await login(email, password);
      router.replace("/studio");
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, field: err.field } : { message: "Something went wrong. Try again." });
      setPending(false);
    }
  }

  const fieldError = (name: string) => (error?.field === name ? error.message : undefined);
  const formError = error && !["email", "username"].includes(error.field ?? "") ? error.message : undefined;

  return (
    <main className="grid min-h-[calc(100dvh-56px)] lg:grid-cols-2">
      <AuthVisual signup={isSignup} />
      <div className="flex items-center justify-center px-4 py-16 sm:px-6"><div className="fade-in-once w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">{isSignup ? "Create your account" : "Sign in"}</h1>
        <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4" noValidate>
          <Field label="Email" name="email" type="email" autoComplete="email" required error={fieldError("email")} />
          {isSignup && (
            <Field label="Username" name="username" autoComplete="username" required minLength={3} maxLength={24}
              hint="3 to 24 letters, numbers or underscores." error={fieldError("username")} />
          )}
          <Field label="Password" name="password" type="password" required minLength={isSignup ? 8 : undefined}
            autoComplete={isSignup ? "new-password" : "current-password"}
            hint={isSignup ? "At least 8 characters." : undefined} />
          {!isSignup && <p className="-mt-2 text-sm"><Link href="/forgot-password" className="text-fg-muted underline underline-offset-4 hover:text-accent">Forgot your password?</Link></p>}
          {formError && <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">{formError}</p>}
          <Button type="submit" disabled={pending} className="mt-2">
            {pending ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
          </Button>
        </form>
        <p className="mt-6 text-sm text-fg-muted">
          {isSignup ? "Already have an account? " : "New to Karo3D? "}
          <Link href={isSignup ? "/login" : "/signup"} className="text-fg underline underline-offset-4 hover:text-accent">
            {isSignup ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </div></div>
    </main>
  );
}
