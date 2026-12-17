"use client";

import Link from "next/link";
import { useState } from "react";
import { Table, Td } from "@/components/admin/bits";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, ErrorNote, Loading, TextArea } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { dateShort, pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type P = { id: string; amountPkr: number; method: string; reference: string; note: string | null; status: string; createdAt: string; customer: string; orderId: string | null; requestId: string | null; title: string };
const METHOD: Record<string, string> = { bank_transfer: "Bank transfer", jazzcash: "JazzCash", easypaisa: "Easypaisa", cash_on_delivery: "Cash on delivery" };

function Instructions() {
  const { data, reload } = useApi<{ instructions: string }>("/admin/settings/payment-instructions");
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  if (!data) return null;
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try { await api("/admin/settings/payment-instructions", { method: "PUT", body: { instructions: String(new FormData(e.currentTarget).get("instructions") ?? "") } }); setMsg({ ok: true, text: "Saved." }); reload(); }
    catch (err) { setMsg({ ok: false, text: errorMessage(err) }); }
  }
  return (
    <form onSubmit={save} className="mb-8 max-w-xl space-y-3 rounded-panel border border-line bg-surface-1 p-5">
      <TextArea label="What customers see when they pay" name="instructions" defaultValue={data.instructions} maxLength={2000} hint="Bank account, JazzCash and Easypaisa numbers, account title." />
      {msg && (msg.ok ? <p role="status" className="text-sm text-accent">{msg.text}</p> : <ErrorNote message={msg.text} />)}
      <Button type="submit" variant="secondary">Save instructions</Button>
    </form>
  );
}

export default function AdminPayments() {
  const [status, setStatus] = useState("pending");
  const { data, error, loading, reload } = useApi<{ payments: P[] }>(`/admin/payments?status=${status}`);
  const [err, setErr] = useState<string>();
  async function act(id: string, action: "confirm" | "reject" | "refund") {
    const note = action === "confirm" ? undefined : window.prompt(action === "reject" ? "Why could the payment not be verified? (the customer will see this)" : "Refund note (optional)") ?? undefined;
    if (action === "refund" && !window.confirm("Mark this payment as refunded?")) return;
    setErr(undefined);
    try { await api(`/admin/payments/${id}`, { method: "POST", body: { action, note: note || undefined } }); reload(); } catch (e) { setErr(errorMessage(e)); }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Payments</h1>
      <p className="mt-2 max-w-xl text-sm text-fg-muted">Customers send their transaction ID after approving a quotation. Check it against your bank, JazzCash or Easypaisa, then confirm. Production starts after a confirmed payment.</p>
      <div className="mt-6"><Instructions /></div>
      <select aria-label="Filter" value={status} onChange={(e) => setStatus(e.target.value)} className="mb-5 h-10 rounded-control border border-line-strong bg-surface-1 px-3 text-sm">
        <option value="pending">Waiting for verification</option><option value="confirmed">Confirmed</option><option value="rejected">Rejected</option><option value="refunded">Refunded</option>
      </select>
      <ErrorNote message={err} />
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : !data?.payments.length ? <EmptyState title="No payments here" /> : (
        <Table head={["For", "Customer", "Amount", "Method", "Reference", "Date", "Status", ""]}>
          {data.payments.map((p) => (
            <tr key={p.id}>
              <Td><Link className="font-medium hover:text-accent" href={p.orderId ? `/admin/orders/${p.orderId}` : `/admin/requests/${p.requestId}`}>{p.title}</Link></Td>
              <Td>@{p.customer}</Td><Td>{pkr(p.amountPkr)}</Td><Td>{METHOD[p.method]}</Td><Td className="font-mono text-xs">{p.reference}</Td><Td>{dateShort(p.createdAt)}</Td>
              <Td><Badge tone={p.status === "confirmed" ? "accent" : p.status === "pending" ? "warn" : "neutral"}>{p.status}</Badge></Td>
              <Td>{p.status === "pending" ? <span className="flex gap-2"><Button className="h-8 px-3" onClick={() => act(p.id, "confirm")}>Confirm</Button><Button variant="ghost" className="h-8 px-3" onClick={() => act(p.id, "reject")}>Reject</Button></span>
                : p.status === "confirmed" ? <Button variant="ghost" className="h-8 px-3" onClick={() => act(p.id, "refund")}>Refund</Button> : null}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
