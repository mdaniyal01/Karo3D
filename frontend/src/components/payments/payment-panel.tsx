"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, ErrorNote, Select } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type Payment = { id: string; amountPkr: number; method: string; reference: string; status: "pending" | "confirmed" | "rejected" | "refunded"; reviewNote: string | null };
const METHOD: Record<string, string> = { bank_transfer: "Bank transfer", jazzcash: "JazzCash", easypaisa: "Easypaisa", cash_on_delivery: "Cash on delivery" };
const TONE = { pending: "warn", confirmed: "accent", rejected: "danger", refunded: "neutral" } as const;
const LABEL = { pending: "Waiting for verification", confirmed: "Confirmed", rejected: "Not verified", refunded: "Refunded" } as const;

/** Shows how to pay once the customer has approved the quotation, takes the transaction reference, and lists payments. */
export function PaymentPanel({ target, status, amount }: { target: { orderId: string } | { requestId: string }; status: string; amount: number | null }) {
  const qs = "orderId" in target ? `orderId=${target.orderId}` : `requestId=${target.requestId}`;
  const list = useApi<{ payments: Payment[] }>(`/payments?${qs}`);
  const info = useApi<{ instructions: string | null }>(status === "approved" ? "/payment-info" : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const payments = list.data?.payments ?? [];
  const open = payments.some((p) => p.status === "pending" || p.status === "confirmed");
  if (!payments.length && status !== "approved") return null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(undefined);
    try {
      await api("/payments", { method: "POST", body: { ...target, method: f.get("method"), reference: String(f.get("reference") ?? ""), note: String(f.get("note") ?? "") || undefined } });
      list.reload();
    } catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  }

  return (
    <section className="rounded-panel border border-line bg-surface-1 p-5">
      <h2 className="font-medium">Payment</h2>
      {payments.length > 0 && (
        <ul className="mt-3 space-y-2 text-sm">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{pkr(p.amountPkr)} · {METHOD[p.method]} · ref {p.reference}</span>
              <span className="flex items-center gap-2">{p.reviewNote && <span className="text-fg-subtle">{p.reviewNote}</span>}<Badge tone={TONE[p.status]}>{LABEL[p.status]}</Badge></span>
            </li>
          ))}
        </ul>
      )}
      {status === "approved" && !open && (
        <form onSubmit={submit} className="mt-4 flex max-w-md flex-col gap-4">
          <p className="text-sm text-fg-muted">Amount to pay: <b className="text-fg">{pkr(amount)}</b></p>
          {info.data?.instructions
            ? <p className="whitespace-pre-wrap rounded-control border border-line-strong bg-bg px-3 py-2 text-sm">{info.data.instructions}</p>
            : <p className="text-sm text-fg-muted">Payment details will be shared by our team. You can also choose cash on delivery.</p>}
          <Select label="How did you pay?" name="method">
            <option value="bank_transfer">Bank transfer</option><option value="jazzcash">JazzCash</option>
            <option value="easypaisa">Easypaisa</option><option value="cash_on_delivery">Cash on delivery</option>
          </Select>
          <Field label="Transaction ID or reference" name="reference" required minLength={3} hint="For cash on delivery, write COD." />
          <ErrorNote message={error} />
          <div><Button type="submit" disabled={busy}>{busy ? "Sending…" : "Submit payment details"}</Button></div>
        </form>
      )}
    </section>
  );
}
