"use client";

import Link from "next/link";
import { useState } from "react";
import { useRequireUser } from "@/components/auth/auth-provider";
import { ModelCard } from "@/components/models/model-card";
import { LinkButton } from "@/components/ui/button";
import { Badge, EmptyState, ErrorNote, Loading, PageShell, Tabs } from "@/components/ui/misc";
import { dateShort, pkr } from "@/lib/format";
import type { ModelCardData } from "@/lib/types";
import { useApi } from "@/lib/use-api";

type Tab = "models" | "saved" | "requests" | "orders";

function Models({ path, empty }: { path: string; empty: React.ReactNode }) {
  const { data, error, loading } = useApi<{ models: ModelCardData[] }>(path);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error.message} />;
  if (!data?.models.length) return <EmptyState title="Nothing here yet">{empty}</EmptyState>;
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{data.models.map((m) => <ModelCard key={m.id} m={m} showStatus />)}</div>;
}

type Row = { id: string; title: string; status: string; createdAt: string; amount: number | null };

function Rows({ path, base, field, labelsKey, empty }: { path: string; base: string; field: "requests" | "orders"; labelsKey: string; empty: React.ReactNode }) {
  const { data, error, loading } = useApi<Record<string, unknown>>(path);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error.message} />;
  const raw = (data?.[field] as { id: string; title?: string; modelTitle?: string; status: string; createdAt: string; quotedAmountPkr: number | null }[]) ?? [];
  const labels = (data?.labels ?? {}) as Record<string, string>;
  void labelsKey;
  const rows: Row[] = raw.map((r) => ({ id: r.id, title: r.title ?? r.modelTitle ?? "", status: r.status, createdAt: r.createdAt, amount: r.quotedAmountPkr }));
  if (!rows.length) return <EmptyState title="Nothing here yet">{empty}</EmptyState>;
  return (
    <ul className="divide-y divide-line rounded-panel border border-line">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`${base}/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 hover:bg-surface-1">
            <div><p className="font-medium">{r.title}</p><p className="text-sm text-fg-subtle">{dateShort(r.createdAt)}</p></div>
            <div className="flex items-center gap-3">{r.amount != null && <span className="text-sm text-fg-muted">{pkr(r.amount)}</span>}<Badge tone={r.status === "delivered" ? "accent" : "neutral"}>{labels[r.status] ?? r.status}</Badge></div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function StudioPage() {
  const user = useRequireUser();
  const [tab, setTab] = useState<Tab>("models");
  if (!user) return <Loading label="Loading your studio…" />;

  return (
    <PageShell title="My Studio" description={`Signed in as @${user.username}`}
      actions={<div className="flex gap-2"><LinkButton href="/create/upload">Upload a model</LinkButton><LinkButton href="/request" variant="secondary">Request a creation</LinkButton></div>}>
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: "models", label: "My models" }, { id: "saved", label: "Saved" }, { id: "requests", label: "My requests" }, { id: "orders", label: "My orders" },
      ]} />
      {tab === "models" && <Models path="/models/mine" empty={<>Upload a file to add your first model. Drafts and private models appear here too.</>} />}
      {tab === "saved" && <Models path="/models/saved" empty={<>Models you save from Explore appear here.</>} />}
      {tab === "requests" && <Rows path="/requests/mine" base="/requests" field="requests" labelsKey="labels" empty={<>Requests for custom designs appear here, with their status and quotation.</>} />}
      {tab === "orders" && <Rows path="/orders/mine" base="/orders" field="orders" labelsKey="labels" empty={<>Print orders appear here. Open a model that allows printing and choose Print this model.</>} />}
    </PageShell>
  );
}
