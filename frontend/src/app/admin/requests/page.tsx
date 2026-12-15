"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Table, Td } from "@/components/admin/bits";
import { Badge, EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { dateShort, pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type R = { id: string; title: string; status: string; quantity: number; deadline: string | null; createdAt: string; quotedAmountPkr: number | null; customer: string };

function Inner() {
  const status = useSearchParams().get("status") ?? "";
  const { data, error, loading } = useApi<{ requests: R[]; labels: Record<string, string> }>(`/admin/requests${status ? `?status=${status}` : ""}`);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Custom requests</h1>
      <form className="my-5"><select name="status" defaultValue={status} aria-label="Filter by status" onChange={(e) => e.currentTarget.form?.submit()} className="h-10 rounded-control border border-line-strong bg-surface-1 px-3 text-sm">
        <option value="">All statuses</option>
        {Object.entries(data?.labels ?? {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select></form>
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : !data?.requests.length ? <EmptyState title="No requests" /> : (
        <Table head={["Request", "Customer", "Status", "Qty", "Needed by", "Quote", "Received"]}>
          {data.requests.map((r) => (
            <tr key={r.id} className="hover:bg-surface-1">
              <Td><Link href={`/admin/requests/${r.id}`} className="font-medium hover:text-accent">{r.title}</Link></Td>
              <Td>@{r.customer}</Td><Td><Badge tone={r.status === "new" ? "accent" : "neutral"}>{data.labels[r.status]}</Badge></Td>
              <Td>{r.quantity}</Td><Td>{r.deadline ?? "-"}</Td><Td>{pkr(r.quotedAmountPkr)}</Td><Td>{dateShort(r.createdAt)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
export default function AdminRequests() { return <Suspense fallback={<Loading />}><Inner /></Suspense>; }
