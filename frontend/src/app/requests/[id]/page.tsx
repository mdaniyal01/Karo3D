"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useRequireUser } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Badge, ErrorNote, Loading, PageShell } from "@/components/ui/misc";
import { PaymentPanel } from "@/components/payments/payment-panel";
import { StatusTimeline } from "@/components/ui/status-timeline";
import { API_BASE, api, errorMessage } from "@/lib/api";
import { fileSize, pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type Data = {
  request: { id: string; title: string; description: string; intendedUse: string | null; dimensionsNote: string | null; materialNote: string | null; quantity: number; deadline: string | null; status: string; quotedAmountPkr: number | null; quoteNote: string | null; deliveryAddress: string | null; phone: string | null };
  files: { id: string; filename: string; sizeBytes: number }[];
  events: { id: string; toStatus: string; note: string | null; createdAt: string; actor: string | null }[];
  labels: Record<string, string>;
};

function Inner() {
  const { id } = useParams<{ id: string }>();
  const failed = useSearchParams().get("upload") === "failed";
  const user = useRequireUser();
  const { data, error, loading, reload } = useApi<Data>(user ? `/requests/${id}` : null);
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (!user || (loading && !data)) return <Loading />;
  if (error || !data) return <PageShell title="Request not found"><p className="text-fg-muted">{error?.message}</p></PageShell>;
  const { request: r, labels } = data;
  const canApprove = ["quotation_sent", "awaiting_approval"].includes(r.status);
  const canCancel = ["new", "under_review", "design_in_progress", "preview_sent", "quotation_sent", "awaiting_approval"].includes(r.status);

  async function act(path: string) {
    setBusy(true); setErr(undefined);
    try { await api(`/requests/${id}/${path}`, { method: "POST" }); reload(); } catch (e) { setErr(errorMessage(e)); }
    setBusy(false);
  }

  return (
    <PageShell title={r.title} description={`Request status: ${labels[r.status] ?? r.status}`}>
      {failed && <div className="mb-6"><ErrorNote message="Your request was saved, but some attached files failed to upload. Contact us to send them." /></div>}
      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          {r.quotedAmountPkr != null && (
            <section className="rounded-panel border border-accent/40 bg-accent/5 p-5">
              <p className="text-sm text-fg-muted">Quotation</p>
              <p className="mt-1 text-2xl font-semibold">{pkr(r.quotedAmountPkr)}</p>
              {r.quoteNote && <p className="mt-2 text-sm text-fg-muted">{r.quoteNote}</p>}
              {canApprove && <div className="mt-4 flex gap-3"><Button disabled={busy} onClick={() => act("approve")}>Approve quotation</Button></div>}
            </section>
          )}
          <PaymentPanel target={{ requestId: r.id }} status={r.status} amount={r.quotedAmountPkr} />
          <section>
            <h2 className="font-medium">Your request</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">{r.description}</p>
            <dl className="mt-4 grid max-w-lg grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-fg-muted">Quantity</dt><dd>{r.quantity}</dd>
              {r.dimensionsNote && <><dt className="text-fg-muted">Dimensions</dt><dd>{r.dimensionsNote}</dd></>}
              {r.materialNote && <><dt className="text-fg-muted">Material</dt><dd>{r.materialNote}</dd></>}
              {r.intendedUse && <><dt className="text-fg-muted">Use</dt><dd>{r.intendedUse}</dd></>}
              {r.deadline && <><dt className="text-fg-muted">Needed by</dt><dd>{r.deadline}</dd></>}
            </dl>
          </section>
          {data.files.length > 0 && (
            <section>
              <h2 className="font-medium">Attachments</h2>
              <ul className="mt-2 space-y-1 text-sm">{data.files.map((f) => <li key={f.id}><a className="text-fg hover:text-accent" href={`${API_BASE}/requests/${r.id}/files/${f.id}`}>{f.filename}</a> <span className="text-fg-subtle">({fileSize(f.sizeBytes)})</span></li>)}</ul>
            </section>
          )}
          <ErrorNote message={err} />
          {canCancel && <Button variant="ghost" disabled={busy} className="text-danger hover:text-danger" onClick={() => window.confirm("Cancel this request?") && act("cancel")}>Cancel request</Button>}
        </div>
        <aside>
          <h2 className="mb-4 font-medium">Progress <Badge tone="accent">{labels[r.status] ?? r.status}</Badge></h2>
          <StatusTimeline events={data.events} labels={labels} />
        </aside>
      </div>
    </PageShell>
  );
}

export default function RequestDetailPage() {
  return <Suspense fallback={<Loading />}><Inner /></Suspense>;
}
