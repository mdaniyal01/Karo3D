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
      <form role="search" onSubmit={(e) => { e.preventDefault(); update({ q: String(new FormData(e.currentTarget).get("q") ?? "") }); }} className="mb-5 flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
          <input name="q" type="search" defaultValue={q} placeholder="Search by name, description or #tag" aria-label="Search" className={`${control} w-full pl-9`} />
        </div>
        <div role="group" aria-label="Sort" className="flex overflow-hidden rounded-control border border-line-strong">
          {[["new", "Newest"], ["popular", "Most liked"]].map(([v, l]) => (
            <button key={v} type="button" aria-pressed={sort === v} onClick={() => update({ sort: v })} className={`h-10 px-4 text-sm transition-colors ${sort === v ? "bg-surface-3 text-fg" : "bg-surface-1 text-fg-muted hover:text-fg"}`}>{l}</button>
          ))}
        </div>
      </form>
      <div className="mb-8 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Category">
        {["", ...CATEGORIES].map((c) => (
          <button key={c || "all"} type="button" aria-pressed={category === c} onClick={() => update({ category: c })}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${category === c ? "border-accent bg-accent/10 text-accent" : "border-line-strong text-fg-muted hover:border-fg-subtle hover:text-fg"}`}>{c || "All"}</button>
        ))}
      </div>
      <ModelGrid key={query} query={query} empty={<>No published models match yet. Be the first to share one.</>} />
    </PageShell>
  );
}

export default function ExplorePage() {
  return <Suspense fallback={<Loading />}><ExploreInner /></Suspense>;
}
