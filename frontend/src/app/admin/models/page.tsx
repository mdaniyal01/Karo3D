"use client";

import Link from "next/link";
import { useState } from "react";
import { Table, Td } from "@/components/admin/bits";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { dateShort } from "@/lib/format";
import type { ModelCardData } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function AdminModels() {
  const [filter, setFilter] = useState("all");
  const { data, error, loading, reload } = useApi<{ models: ModelCardData[] }>(`/admin/models?filter=${filter}`);
  const [err, setErr] = useState<string>();
  async function set(id: string, body: object) {
    setErr(undefined);
    try { await api(`/admin/models/${id}`, { method: "POST", body }); reload(); } catch (e) { setErr(errorMessage(e)); }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Models</h1>
      <select aria-label="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} className="my-5 h-10 rounded-control border border-line-strong bg-surface-1 px-3 text-sm">
        <option value="all">All</option><option value="hidden">Hidden</option><option value="featured">Featured</option>
      </select>
      <ErrorNote message={err} />
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : !data?.models.length ? <EmptyState title="No models" /> : (
        <Table head={["Model", "Creator", "Visibility", "Likes", "Added", "Actions"]}>
          {data.models.map((m) => (
            <tr key={m.id}>
              <Td><Link href={`/models/${m.id}`} className="font-medium hover:text-accent">{m.title}</Link></Td>
              <Td>@{m.ownerUsername}</Td>
              <Td><span className="flex gap-1.5"><Badge>{m.visibility}</Badge>{m.hiddenByAdmin && <Badge tone="danger">hidden</Badge>}{m.featured && <Badge tone="accent">featured</Badge>}</span></Td>
              <Td>{m.likes}</Td><Td>{dateShort(m.createdAt)}</Td>
              <Td><span className="flex gap-2">
                <Button variant="secondary" className="h-8 px-3" onClick={() => set(m.id, { hidden: !m.hiddenByAdmin })}>{m.hiddenByAdmin ? "Unhide" : "Hide"}</Button>
                <Button variant="secondary" className="h-8 px-3" onClick={() => set(m.id, { featured: !m.featured })}>{m.featured ? "Unfeature" : "Feature"}</Button>
              </span></Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
