"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { QueueButton } from "@/components/admin/queue-button";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, ErrorNote, Loading, Select, TextArea } from "@/components/ui/misc";
import { StatusTimeline } from "@/components/ui/status-timeline";
import { API_BASE, api, errorMessage } from "@/lib/api";
import { fileSize, pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type Data = {
  request: { id: string; title: string; description: string; intendedUse: string | null; dimensionsNote: string | null; materialNote: string | null; quantity: number; deadline: string | null; status: string; quotedAmountPkr: number | null; deliveryAddress: string | null; phone: string | null };
  files: { id: string; filename: string; sizeBytes: number }[];
  events: { id: string; toStatus: string; note: string | null; createdAt: string; actor: string | null }[];
  customer: { username: string; email?: string };
  labels: Record<string, string>;
};

export default function AdminRequest() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<Data>(`/requests/${id}`);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error?.message} />;
  const { request: r, labels } = data;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const amount = String(f.get("amount") ?? "").trim();
    setBusy(true); setMsg(undefined);
    try {
      await api(`/admin/requests/${id}/status`, { method: "POST", body: {
        status: f.get("status"), note: String(f.get("note") ?? "").trim() || undefined,
        quotedAmountPkr: amount ? Number(amount) : undefined, quoteNote: String(f.get("quoteNote") ?? "").trim() || undefined,
      } });
      setMsg({ ok: true, text: "Updated. The customer has been notified." }); reload();
    } catch (err) { setMsg({ ok: false, text: errorMessage(err) }); }
    setBusy(false);
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{r.title}</h1>
      <p className="mt-1 text-sm text-fg-muted">From @{data.customer.username} {data.customer.email && `(${data.customer.email})`} · {r.phone ?? "no phone"} <Badge tone="accent">{labels[r.status]}</Badge></p>
      <div className="mt-8 grid gap-10 xl:grid-cols-[1fr_340px]">
        <div className="space-y-8">
          <section><h2 className="font-medium">Brief</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">{r.description}</p>
            <dl className="mt-4 grid max-w-lg grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-fg-muted">Quantity</dt><dd>{r.quantity}</dd>
              <dt className="text-fg-muted">Dimensions</dt><dd>{r.dimensionsNote ?? "-"}</dd>
              <dt className="text-fg-muted">Material</dt><dd>{r.materialNote ?? "-"}</dd>
              <dt className="text-fg-muted">Use</dt><dd>{r.intendedUse ?? "-"}</dd>
              <dt className="text-fg-muted">Needed by</dt><dd>{r.deadline ?? "-"}</dd>
              <dt className="text-fg-muted">Delivery</dt><dd className="whitespace-pre-wrap">{r.deliveryAddress ?? "-"}</dd>
              <dt className="text-fg-muted">Current quote</dt><dd>{pkr(r.quotedAmountPkr)}</dd>
            </dl></section>
          <section><h2 className="font-medium">Attachments</h2>
            {data.files.length === 0 ? <p className="mt-2 text-sm text-fg-muted">None.</p> : <ul className="mt-2 space-y-1 text-sm">{data.files.map((f) => <li key={f.id}><a className="hover:text-accent" href={`${API_BASE}/requests/${r.id}/files/${f.id}`}>{f.filename}</a> <span className="text-fg-subtle">({fileSize(f.sizeBytes)})</span></li>)}</ul>}</section>
          <section><h2 className="mb-4 font-medium">History</h2><StatusTimeline events={data.events} labels={labels} /></section>
        </div>
        <form onSubmit={save} className="h-fit space-y-4 rounded-panel border border-line bg-surface-1 p-5">
          <h2 className="font-medium">Update request</h2>
          <Select label="Status" name="status" defaultValue={r.status}>{Object.entries(labels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
          <Field label="Quotation (PKR)" name="amount" type="number" min={1} defaultValue={r.quotedAmountPkr ?? ""} hint="Required when sending a quotation." />
          <TextArea label="Quotation details" name="quoteNote" className="min-h-20" />
          <TextArea label="Message to customer" name="note" className="min-h-20" hint="Shown in their timeline and notification." />
          {msg && (msg.ok ? <p role="status" className="text-sm text-accent">{msg.text}</p> : <ErrorNote message={msg.text} />)}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save and notify"}</Button>
          {["approved", "manufacturing"].includes(r.status) && <QueueButton target={{ requestId: r.id }} />}
        </form>
      </div>
    </>
  );
}
