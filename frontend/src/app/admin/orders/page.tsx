"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Table, Td } from "@/components/admin/bits";
import { Badge, EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { dateShort, pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type O = { id: string; modelTitle: string; status: string; quantity: number; material: string; color: string; quotedAmountPkr: number | null; createdAt: string; customer: string };

function Inner() {
  const status = useSearchParams().get("status") ?? "";
  const { data, error, loading } = useApi<{ orders: O[]; labels: Record<string, string> }>(`/admin/orders${status ? `?status=${status}` : ""}`);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Print orders</h1>
      <form className="my-5"><select name="status" defaultValue={status} aria-label="Filter by status" onChange={(e) => e.currentTarget.form?.submit()} className="h-10 rounded-control border border-line-strong bg-surface-1 px-3 text-sm">
        <option value="">All statuses</option>
        {Object.entries(data?.labels ?? {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select></form>
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : !data?.orders.length ? <EmptyState title="No orders" /> : (
        <Table head={["Model", "Customer", "Status", "Order", "Quote", "Placed"]}>
          {data.orders.map((o) => (
            <tr key={o.id} className="hover:bg-surface-1">
              <Td><Link href={`/admin/orders/${o.id}`} className="font-medium hover:text-accent">{o.modelTitle}</Link></Td>
              <Td>@{o.customer}</Td><Td><Badge tone={o.status === "requested" ? "accent" : "neutral"}>{data.labels[o.status]}</Badge></Td>
              <Td>{o.quantity} × {o.material}, {o.color}</Td><Td>{pkr(o.quotedAmountPkr)}</Td><Td>{dateShort(o.createdAt)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
export default function AdminOrders() { return <Suspense fallback={<Loading />}><Inner /></Suspense>; }
