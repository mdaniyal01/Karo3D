"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button, LinkButton } from "@/components/ui/button";
import { Badge, EmptyState, ErrorNote, Loading, PageShell, Select } from "@/components/ui/misc";
import { LazyViewer } from "@/components/viewer/lazy-viewer";
import { api, errorMessage } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { ModelCardData } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import type { Challenge } from "../page";

type Sub = { id: string; modelId: string; slug: string; title: string; creator: string; hasPreview: boolean; votes: number; voted: boolean; isMine: boolean; isWinner: boolean };

export default function ChallengePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<{ challenge: Challenge; submissions: Sub[] }>(`/challenges/${id}`);
  const mine = useApi<{ models: ModelCardData[] }>(user ? "/models/mine" : null);
  const [msg, setMsg] = useState<string>();

  if (loading && !data) return <Loading />;
  if (error || !data) return <PageShell title="Challenge not found"><LinkButton href="/challenges" variant="secondary">All challenges</LinkButton></PageShell>;
  const c = data.challenge;
  const eligible = (mine.data?.models ?? []).filter((m) => m.visibility === "public" && !m.hiddenByAdmin);
  const entered = data.submissions.some((s) => s.isMine);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(undefined);
    try { await api(`/challenges/${id}/submit`, { method: "POST", body: { modelId: new FormData(e.currentTarget).get("modelId") } }); reload(); }
    catch (err) { setMsg(errorMessage(err)); }
  }
  async function vote(s: Sub) {
    if (!user) { router.push("/login"); return; }
    setMsg(undefined);
    try { await api(`/challenges/${id}/vote`, { method: s.voted ? "DELETE" : "POST", body: { submissionId: s.id } }); reload(); }
    catch (err) { setMsg(errorMessage(err)); }
  }

  return (
    <PageShell title={c.title} description={c.brief}>
      <p className="-mt-4 mb-8 flex flex-wrap items-center gap-3 text-sm text-fg-muted">
        <Badge tone={c.state === "open" ? "accent" : "neutral"}>{c.state === "open" ? "Open" : c.state === "upcoming" ? "Starts soon" : "Closed"}</Badge>
        <span>{dateTime(c.startsAt)} to {dateTime(c.endsAt)}</span>{c.prize && <span>Prize: {c.prize}</span>}
      </p>
      {c.state === "open" && (
        <section className="mb-10 max-w-md">
          {!user ? <p className="text-sm text-fg-muted"><Link href="/login" className="underline underline-offset-4 hover:text-accent">Sign in</Link> to enter or vote.</p>
            : entered ? <p className="text-sm text-fg-muted">You have entered this challenge.</p>
            : eligible.length === 0 ? <p className="text-sm text-fg-muted">To enter, <Link href="/create/upload" className="underline underline-offset-4 hover:text-accent">upload a model</Link> and make it public first.</p>
            : (
              <form onSubmit={submit} className="flex items-end gap-3">
                <div className="flex-1"><Select label="Enter one of your public models" name="modelId">{eligible.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</Select></div>
                <Button type="submit">Enter</Button>
              </form>
            )}
        </section>
      )}
      <ErrorNote message={msg} />
      {data.submissions.length === 0 ? <EmptyState title="No entries yet" /> : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.submissions.map((s) => (
            <article key={s.id} className={`overflow-hidden rounded-panel border bg-surface-1 ${s.isWinner ? "border-accent" : "border-line"}`}>
              <Link href={`/models/${s.slug}`} className="block aspect-[4/3] border-b border-line">
                {s.hasPreview ? <LazyViewer src={`/models/${s.modelId}/preview`} whenVisible autoRotate interactive={false} /> : <div className="flex h-full items-center justify-center text-sm text-fg-subtle">No preview</div>}
              </Link>
              <div className="p-4">
                <p className="flex items-center gap-2 font-medium">{s.title}{s.isWinner && <Badge tone="accent">Winner</Badge>}</p>
                <p className="text-sm text-fg-muted">by @{s.creator}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-sm text-fg-muted">{s.votes} votes</span>
                  {c.state === "open" && !s.isMine && <Button variant={s.voted ? "secondary" : "primary"} className="h-8 px-3" onClick={() => vote(s)}>{s.voted ? "Voted" : "Vote"}</Button>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </PageShell>
  );
}
