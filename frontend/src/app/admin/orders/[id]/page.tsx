"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { QueueButton } from "@/components/admin/queue-button";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, ErrorNote, Loading, TextArea } from "@/components/ui/misc";
import { StatusTimeline } from "@/components/ui/status-timeline";
import { API_BASE, api, errorMessage } from "@/lib/api";
import { pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type Data = {
  order: { id: string; modelId: string | null; modelTitle: string; material: string; color: string; quantity: number; scalePercent: number; status: string; quotedAmountPkr: number | null; notes: string | null; deliveryAddress: string; phone: string };
  events: { id: string; toStatus: string; note: string | null; createdAt: string; actor: string | null }[];
  labels: Record<string, string>;
  customer?: { username: string; email: string };
};

const NEXT: Record<string, string[]> = {
  approved: ["printing"], printing: ["quality_check"], quality_check: ["dispatched"], dispatched: ["delivered"],
};

export default function AdminOrder() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<Data>(`/orders/${id}`);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error?.message} />;
  const { order: o, labels } = data;

  async function run(path: string, body: unknown, ok: string) {
    setBusy(true); setMsg(undefined);
    try { await api(`/admin/orders/${id}/${path}`, { method: "POST", body }); setMsg({ ok: true, text: ok }); reload(); }
    catch (e) { setMsg({ ok: false, text: errorMessage(e) }); }
    setBusy(false);
  }

  async function quote(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run("quote", { amountPkr: Number(f.get("amount")), note: String(f.get("note") ?? "").trim() || undefined }, "Quotation sent to the customer.");
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{o.modelTitle}</h1>
      <p className="mt-1 text-sm text-fg-muted">@{data.customer?.username} ({data.customer?.email}) · {o.phone} <Badge tone="accent">{labels[o.status]}</Badge></p>
      <div className="mt-8 grid gap-10 xl:grid-cols-[1fr_340px]">
        <div className="space-y-8">
          <section>
            <h2 className="font-medium">Order</h2>
            <dl className="mt-3 grid max-w-lg grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-fg-muted">Material</dt><dd>{o.material}</dd>
              <dt className="text-fg-muted">Colour</dt><dd>{o.color}</dd>
              <dt className="text-fg-muted">Quantity</dt><dd>{o.quantity}</dd>
              <dt className="text-fg-muted">Scale</dt><dd>{o.scalePercent}%</dd>
              <dt className="text-fg-muted">Delivery</dt><dd className="whitespace-pre-wrap">{o.deliveryAddress}</dd>
              <dt className="text-fg-muted">Quote</dt><dd>{pkr(o.quotedAmountPkr)}</dd>
              {o.notes && <><dt className="text-fg-muted">Notes</dt><dd>{o.notes}</dd></>}
            </dl>
          </section>
          <section>
            <h2 className="font-medium">Review the model</h2>
            {o.modelId ? (
              <div className="mt-3 flex gap-3">
                <Link href={`/models/${o.modelId}`} className="rounded-control border border-line-strong bg-surface-2 px-4 py-2 text-sm hover:bg-surface-3">Open model (size, mesh check)</Link>
                <a href={`${API_BASE}/models/${o.modelId}/download`} className="rounded-control border border-line-strong bg-surface-2 px-4 py-2 text-sm hover:bg-surface-3">Download original</a>
              </div>
            ) : <p className="mt-2 text-sm text-warn">The creator deleted this model after the order was placed.</p>}
            <p className="mt-2 text-xs text-fg-subtle">Slice it in Bambu Studio or OrcaSlicer to estimate time and material before quoting. Automatic pricing is not built yet.</p>
          </section>
          <section><h2 className="mb-4 font-medium">History</h2><StatusTimeline events={data.events} labels={labels} /></section>
        </div>
        <div className="h-fit space-y-6">
          {["requested", "quoted"].includes(o.status) && (
            <form onSubmit={quote} className="space-y-4 rounded-panel border border-line bg-surface-1 p-5">
              <h2 className="font-medium">{o.status === "quoted" ? "Revise quotation" : "Send quotation"}</h2>
              <Field label="Amount (PKR)" name="amount" type="number" min={1} required defaultValue={o.quotedAmountPkr ?? ""} />
              <TextArea label="Details for the customer" name="note" className="min-h-20" />
              <Button type="submit" disabled={busy} className="w-full">Send quotation</Button>
            </form>
          )}
          {(NEXT[o.status] ?? []).length > 0 && (
            <div className="space-y-3 rounded-panel border border-line bg-surface-1 p-5">
              <h2 className="font-medium">Production</h2>
              {NEXT[o.status]!.map((s) => <Button key={s} disabled={busy} className="w-full" onClick={() => run("status", { status: s }, `Moved to ${labels[s]}.`)}>Mark as {labels[s]}</Button>)}
            </div>
          )}
          {["approved", "printing"].includes(o.status) && <QueueButton target={{ orderId: o.id }} />}
          {!["delivered", "cancelled", "rejected"].includes(o.status) && (
            <Button variant="ghost" disabled={busy} className="w-full text-danger hover:text-danger" onClick={() => window.confirm("Decline this order?") && run("status", { status: "rejected", note: "We are unable to print this model." }, "Order declined.")}>Decline order</Button>
          )}
          {msg && (msg.ok ? <p role="status" className="text-sm text-accent">{msg.text}</p> : <ErrorNote message={msg.text} />)}
        </div>
      </div>
    </>
  );
}
