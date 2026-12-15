"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ModelGrid } from "@/components/models/model-grid";
import { LinkButton } from "@/components/ui/button";
import { Loading, PageShell } from "@/components/ui/misc";
import { CATEGORIES } from "@/lib/types";

const control = "h-10 rounded-control border border-line-strong bg-surface-1 px-3 text-sm outline-none placeholder:text-fg-subtle focus:border-accent";

function ExploreInner() {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const sort = params.get("sort") ?? "new";
  const query = new URLSearchParams({ ...(q && { q }), ...(category && { category }), sort }).toString();

  function update(next: Record<string, string>) {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    router.replace(`/explore?${p.toString()}`);
  }

  return (
    <PageShell title="Explore" description="3D creations from the Karo3D community." actions={<LinkButton href="/create/upload">Share a model</LinkButton>}>
      <form role="search" onSubmit={(e) => { e.preventDefault(); update({ q: String(new FormData(e.currentTarget).get("q") ?? "") }); }} className="mb-8 flex flex-wrap gap-3">
        <input name="q" type="search" defaultValue={q} placeholder="Search by name, description or #tag" aria-label="Search" className={`${control} min-w-60 flex-1`} />
        <select aria-label="Category" value={category} onChange={(e) => update({ category: e.target.value })} className={control}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Sort" value={sort} onChange={(e) => update({ sort: e.target.value })} className={control}>
          <option value="new">Newest</option>
          <option value="popular">Most liked</option>
        </select>
        <button type="submit" className="h-10 rounded-control border border-line-strong bg-surface-2 px-4 text-sm hover:bg-surface-3">Search</button>
      </form>
      <ModelGrid key={query} query={query} empty={<>No published models match yet. Be the first to share one.</>} />
    </PageShell>
  );
}

export default function ExplorePage() {
  return <Suspense fallback={<Loading />}><ExploreInner /></Suspense>;
}
