"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/components/auth/auth-provider";

const upcoming = ["My designs", "Uploaded models", "Drafts", "Saved models", "My orders", "My requests"];

export default function StudioPage() {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (user === null) router.replace("/login");
  }, [user, router]);

  if (!user) {
    return <main className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6 text-fg-muted">Loading your studio…</main>;
  }

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">My Studio</h1>
      <p className="mt-2 text-fg-muted">Signed in as @{user.username} ({user.email})</p>

      <h2 className="mt-12 text-lg font-medium">Coming to your studio</h2>
      <p className="mt-1 max-w-xl text-sm text-fg-muted">
        These sections are not built yet. They will appear here as each feature launches.
      </p>
      <ul className="mt-4 grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
        {upcoming.map((name) => (
          <li key={name} className="bg-surface-1 px-4 py-4 text-sm text-fg-muted">{name}</li>
        ))}
      </ul>
    </main>
  );
}
