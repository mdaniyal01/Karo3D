"use client";

import Link from "next/link";
import { Badge, EmptyState, ErrorNote, Loading, PageShell } from "@/components/ui/misc";
import { dateShort } from "@/lib/format";
import { useApi } from "@/lib/use-api";

export type Challenge = { id: string; title: string; brief: string; prize: string | null; startsAt: string; endsAt: string; submissions: number; winnerSubmissionId: string | null; state: "upcoming" | "open" | "closed" };

export default function ChallengesPage() {
  const { data, error, loading } = useApi<{ challenges: Challenge[] }>("/challenges");
  return (
    <PageShell title="Challenges" description="Design competitions. Enter a public model, vote for your favourites, and winners get recognition and prizes.">
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : !data?.challenges.length ? (
        <EmptyState title="No challenges yet">New design challenges are announced here.</EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.challenges.map((c) => (
            <li key={c.id}>
              <Link href={`/challenges/${c.id}`} className="block rounded-panel border border-line bg-surface-1 p-5 transition-colors hover:border-line-strong">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-medium">{c.title}</h2>
                  <Badge tone={c.state === "open" ? "accent" : "neutral"}>{c.state === "open" ? "Open" : c.state === "upcoming" ? "Starts soon" : "Closed"}</Badge>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-fg-muted">{c.brief}</p>
                <p className="mt-4 text-xs text-fg-subtle">{dateShort(c.startsAt)} to {dateShort(c.endsAt)} · {c.submissions} entries{c.prize ? ` · Prize: ${c.prize}` : ""}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
