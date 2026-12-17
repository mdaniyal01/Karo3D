"use client";

import { Stat, Table, Td } from "@/components/admin/bits";
import { ErrorNote, Loading } from "@/components/ui/misc";
import { pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type F = { confirmedPkr: number; refundedPkr: number; pendingCount: number; pendingPkr: number; byMonth: { month: string; total: number }[]; byMethod: { method: string; total: number; count: number }[] };
const METHOD: Record<string, string> = { bank_transfer: "Bank transfer", jazzcash: "JazzCash", easypaisa: "Easypaisa", cash_on_delivery: "Cash on delivery" };

export default function AdminFinance() {
  const { data, error, loading } = useApi<F>("/admin/finance");
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error?.message} />;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Finance</h1>
      <p className="mt-2 text-sm text-fg-muted">Counted from payments you confirmed. Business expenses and creator payouts are not tracked yet.</p>
      <div className="mt-6 grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Confirmed revenue" value={pkr(data.confirmedPkr)} />
        <Stat label="Refunded" value={pkr(data.refundedPkr)} />
        <Stat label="Waiting for verification" value={data.pendingCount} hint={pkr(data.pendingPkr)} />
        <Stat label="Progress to PKR 1 crore" value={`${((data.confirmedPkr / 10_000_000) * 100).toFixed(2)}%`} hint="Of PKR 10,000,000 confirmed" />
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section><h2 className="mb-3 font-medium">By month</h2>
          <Table head={["Month", "Confirmed"]}>{data.byMonth.map((m) => <tr key={m.month}><Td>{m.month}</Td><Td>{pkr(m.total)}</Td></tr>)}</Table></section>
        <section><h2 className="mb-3 font-medium">By payment method</h2>
          <Table head={["Method", "Payments", "Total"]}>{data.byMethod.map((m) => <tr key={m.method}><Td>{METHOD[m.method] ?? m.method}</Td><Td>{m.count}</Td><Td>{pkr(m.total)}</Td></tr>)}</Table></section>
      </div>
    </>
  );
}
