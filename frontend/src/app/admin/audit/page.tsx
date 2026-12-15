"use client";

import { Table, Td } from "@/components/admin/bits";
import { ErrorNote, Loading } from "@/components/ui/misc";
import { dateTime } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type A = { id: string; action: string; targetType: string; targetId: string; meta: unknown; createdAt: string; admin: string | null };

export default function AdminAudit() {
  const { data, error, loading } = useApi<{ actions: A[] }>("/admin/audit");
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Audit log</h1>
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : (
        <Table head={["When", "Admin", "Action", "Target", "Details"]}>
          {data?.actions.map((a) => (
            <tr key={a.id}><Td>{dateTime(a.createdAt)}</Td><Td>@{a.admin ?? "deleted"}</Td><Td>{a.action}</Td><Td className="font-mono text-xs">{a.targetType} {a.targetId.slice(0, 8)}</Td><Td className="font-mono text-xs text-fg-muted">{a.meta ? JSON.stringify(a.meta) : ""}</Td></tr>
          ))}
        </Table>
      )}
    </>
  );
}
