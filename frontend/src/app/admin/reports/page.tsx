"use client";

import Link from "next/link";
import { useState } from "react";
import { Table, Td } from "@/components/admin/bits";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { dateShort } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type R = { id: string; reason: string; details: string | null; status: string; createdAt: string; reporter: string | null; modelId: string | null; modelTitle: string | null };

export default function AdminReports() {
  const { data, error, loading, reload } = useApi<{ reports: R[] }>("/admin/reports");
  const [err, setErr] = useState<string>();
  async function set(id: string, status: string) {
    try { await api(`/admin/reports/${id}`, { method: "POST", body: { status } }); reload(); } catch (e) { setErr(errorMessage(e)); }
  }
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Reports</h1>
      <ErrorNote message={err} />
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : !data?.reports.length ? <EmptyState title="No reports">Copyright complaints and abuse reports from users appear here.</EmptyState> : (
        <Table head={["Item", "Reason", "Details", "Reporter", "Date", "Status"]}>
          {data.reports.map((r) => (
            <tr key={r.id}>
              <Td>{r.modelId ? <Link href={`/models/${r.modelId}`} className="hover:text-accent">{r.modelTitle ?? "Model"}</Link> : "Comment"}</Td>
              <Td><Badge tone={r.reason === "copyright" ? "warn" : "neutral"}>{r.reason}</Badge></Td>
              <Td className="max-w-xs">{r.details ?? "-"}</Td><Td>@{r.reporter ?? "deleted"}</Td><Td>{dateShort(r.createdAt)}</Td>
              <Td>{r.status === "open" ? <span className="flex gap-2"><Button variant="secondary" className="h-8 px-3" onClick={() => set(r.id, "resolved")}>Resolve</Button><Button variant="ghost" className="h-8 px-3" onClick={() => set(r.id, "dismissed")}>Dismiss</Button></span> : <Badge>{r.status}</Badge>}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
