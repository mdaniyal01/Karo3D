"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { useRequireUser } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Badge, ErrorNote, Loading, PageShell } from "@/components/ui/misc";
import { PaymentPanel } from "@/components/payments/payment-panel";
import { StatusTimeline } from "@/components/ui/status-timeline";
import { api, errorMessage } from "@/lib/api";
import { pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type Data = {
  order: { id: string; modelTitle: string; material: string; color: string; quantity: number; scalePercent: number; status: string; quotedAmountPkr: number | null; quoteNote: string | null; notes: string | null; deliveryAddress: string; phone: string };
  events: { id: string; toStatus: string; note: string | null; createdAt: string; actor: string | null }[];
  labels: Record<string, string>;
};

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const user = useRequireUser();
  const { data, error, loading, reload } = useApi<Data>(user ? `/orders/${id}` : null);
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);

  if (!user || (loading && !data)) return <Loading />;
  if (error || !data) return <PageShell title="Order not found"><p className="text-fg-muted">{error?.message}</p></PageShell>;
  const { order: o, labels } = data;

  async function act(path: string) {
    setBusy(true); setErr(undefined);
    try { await api(`/orders/${id}/${path}`, { method: "POST" }); reload(); } catch (e) { setErr(errorMessage(e)); }
    setBusy(false);
  }

  return (
    <PageShell title={o.modelTitle} description={`Print order · ${o.quantity} × ${o.material}, ${o.color}, ${o.scalePercent}% scale`}>
      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          {o.quotedAmountPkr != null ? (
            <section className="rounded-panel border border-accent/40 bg-accent/5 p-5">
              <p className="text-sm text-fg-muted">Quotation</p>
              <p className="mt-1 text-2xl font-semibold">{pkr(o.quotedAmountPkr)}</p>
              {o.quoteNote && <p className="mt-2 text-sm text-fg-muted">{o.quoteNote}</p>}
              {o.status === "quoted" && <div className="mt-4"><Button disabled={busy} onClick={() => act("approve")}>Approve quotation</Button></div>}
            </section>
          ) : o.status === "requested" ? (
            <p className="rounded-panel border border-line bg-surface-1 p-5 text-sm text-fg-muted">We are reviewing your model and will send a quotation here. You will get a notification.</p>
          ) : null}
          <PaymentPanel target={{ orderId: o.id }} status={o.status} amount={o.quotedAmountPkr} />
          <section>
            <h2 className="font-medium">Delivery</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm text-fg-muted">{o.deliveryAddress}</p>
            <p className="text-sm text-fg-muted">{o.phone}</p>
            {o.notes && <><h2 className="mt-6 font-medium">Notes</h2><p className="mt-2 text-sm text-fg-muted">{o.notes}</p></>}
          </section>
          <ErrorNote message={err} />
          {["requested", "quoted", "approved"].includes(o.status) && <Button variant="ghost" disabled={busy} className="text-danger hover:text-danger" onClick={() => window.confirm("Cancel this order?") && act("cancel")}>Cancel order</Button>}
        </div>
        <aside>
          <h2 className="mb-4 font-medium">Progress <Badge tone="accent">{labels[o.status] ?? o.status}</Badge></h2>
          <StatusTimeline events={data.events} labels={labels} />
        </aside>
      </div>
    </PageShell>
  );
}
