"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { ModelCard } from "@/components/models/model-card";
import { Button, LinkButton } from "@/components/ui/button";
import { EmptyState, Loading } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { dateShort } from "@/lib/format";
import type { ModelCardData } from "@/lib/types";
import { useApi } from "@/lib/use-api";

type Profile = {
  creator: { username: string; displayName: string | null; joinedAt: string; followers: number; following: number; totalLikes: number };
  models: ModelCardData[]; isFollowing: boolean; isSelf: boolean;
};

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<Profile>(`/users/${username}`);
  const [msg, setMsg] = useState<string>();

  if (loading && !data) return <Loading />;
  if (error || !data) return <main className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6"><h1 className="text-2xl font-semibold">Creator not found</h1><div className="mt-6"><LinkButton href="/explore" variant="secondary">Back to Explore</LinkButton></div></main>;

  const { creator: c } = data;
  async function follow() {
    if (!user) { router.push("/login"); return; }
    try { await api(`/users/${c.username}/follow`, { method: data!.isFollowing ? "DELETE" : "POST" }); reload(); }
    catch (e) { setMsg(errorMessage(e)); }
  }

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-8">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{c.displayName || `@${c.username}`}</h1>
          <p className="mt-1 text-fg-muted">@{c.username} · Joined {dateShort(c.joinedAt)}</p>
          <p className="mt-4 flex gap-6 text-sm"><span><b>{data.models.length}</b> <span className="text-fg-muted">models</span></span><span><b>{c.followers}</b> <span className="text-fg-muted">followers</span></span><span><b>{c.following}</b> <span className="text-fg-muted">following</span></span><span><b>{c.totalLikes}</b> <span className="text-fg-muted">likes</span></span></p>
        </div>
        {!data.isSelf && <Button variant={data.isFollowing ? "secondary" : "primary"} onClick={follow}>{data.isFollowing ? "Following" : "Follow"}</Button>}
      </header>
      {msg && <p className="mt-4 text-sm text-danger">{msg}</p>}
      <section className="mt-8">
        {data.models.length === 0 ? <EmptyState title="No published models yet" /> : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{data.models.map((m) => <ModelCard key={m.id} m={m} />)}</div>
        )}
      </section>
    </main>
  );
}
