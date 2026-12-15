"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import type { ModelCardData } from "@/lib/types";
import { ModelCard } from "./model-card";

type Page = { models: ModelCardData[]; hasMore: boolean };

/** Paged grid for /explore style queries. Resets when `query` changes (give it a React key from the parent). */
export function ModelGrid({ query, empty }: { query: string; empty: React.ReactNode }) {
  const [items, setItems] = useState<ModelCardData[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Page>(`/explore?${query}&page=${page}`)
      .then((r) => { if (cancelled) return; setItems((prev) => (page === 1 ? r.models : [...prev, ...r.models])); setHasMore(r.hasMore); setDone(true); setBusy(false); })
      .catch((e) => { if (cancelled) return; setError(errorMessage(e)); setDone(true); setBusy(false); });
    return () => { cancelled = true; };
  }, [query, page]);

  if (error) return <ErrorNote message={error} />;
  if (!done) return <Loading label="Loading models…" />;
  if (items.length === 0) return <EmptyState title="Nothing here yet">{empty}</EmptyState>;
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((m) => <ModelCard key={m.id} m={m} />)}
      </div>
      {hasMore && (
        <div className="mt-8 flex justify-center">
          <Button variant="secondary" disabled={busy} onClick={() => { setBusy(true); setPage((p) => p + 1); }}>{busy ? "Loading…" : "Load more"}</Button>
        </div>
      )}
    </>
  );
}
