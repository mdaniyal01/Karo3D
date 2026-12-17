"use client";

import { useState } from "react";
import { Table, Td } from "@/components/admin/bits";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, ErrorNote, Loading, TextArea } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { dateShort } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import type { Challenge } from "../../challenges/page";

type Sub = { id: string; title: string; creator: string; votes: number; isWinner: boolean };

function Winner({ id, onDone }: { id: string; onDone: () => void }) {
  const { data } = useApi<{ submissions: Sub[] }>(`/challenges/${id}`);
  const [err, setErr] = useState<string>();
  if (!data) return null;
  if (!data.submissions.length) return <span className="text-fg-subtle">No entries</span>;
  async function pick(submissionId: string) {
    try { await api(`/admin/challenges/${id}/winner`, { method: "POST", body: { submissionId } }); onDone(); } catch (e) { setErr(errorMessage(e)); }
  }
  return (
    <span className="flex flex-col gap-1">
      <select aria-label="Pick winner" defaultValue="" onChange={(e) => e.target.value && void pick(e.target.value)} className="h-8 rounded-control border border-line-strong bg-surface-1 px-2 text-sm">
        <option value="">Pick winner</option>{data.submissions.map((s) => <option key={s.id} value={s.id}>{s.title} by @{s.creator} ({s.votes})</option>)}
      </select>
      {err && <span className="text-xs text-danger">{err}</span>}
    </span>
  );
}

export default function AdminChallenges() {
  const { data, error, loading, reload } = useApi<{ challenges: Challenge[] }>("/challenges");
  const [err, setErr] = useState<string>();
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    setErr(undefined);
    try {
      await api("/admin/challenges", { method: "POST", body: { title: String(f.get("title")), brief: String(f.get("brief")), prize: String(f.get("prize") ?? ""), startsAt: new Date(String(f.get("startsAt"))).toISOString(), endsAt: new Date(String(f.get("endsAt"))).toISOString() } });
      form.reset(); reload();
    } catch (x) { setErr(errorMessage(x)); }
  }
  async function remove(id: string) {
    if (!window.confirm("Delete this challenge and all its entries?")) return;
    try { await api(`/admin/challenges/${id}`, { method: "DELETE" }); reload(); } catch (x) { setErr(errorMessage(x)); }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Challenges</h1>
      <form onSubmit={create} className="my-6 grid max-w-2xl gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Title" name="title" required placeholder="Design a futuristic desk lamp" /></div>
        <div className="sm:col-span-2"><TextArea label="Brief" name="brief" required minLength={10} /></div>
        <Field label="Starts" name="startsAt" type="datetime-local" required /><Field label="Ends" name="endsAt" type="datetime-local" required />
        <div className="sm:col-span-2"><Field label="Prize" name="prize" placeholder="PKR 5,000 print credit" /></div>
        <div><Button type="submit">Create challenge</Button></div>
      </form>
      <ErrorNote message={err} />
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : (
        <Table head={["Challenge", "Dates", "Entries", "State", "Winner", ""]}>
          {data?.challenges.map((c) => (
            <tr key={c.id}><Td className="font-medium">{c.title}</Td><Td>{dateShort(c.startsAt)} to {dateShort(c.endsAt)}</Td><Td>{c.submissions}</Td>
              <Td><Badge tone={c.state === "open" ? "accent" : "neutral"}>{c.state}</Badge></Td>
              <Td>{c.winnerSubmissionId ? <Badge tone="accent">Chosen</Badge> : c.state === "closed" ? <Winner id={c.id} onDone={reload} /> : "-"}</Td>
              <Td><Button variant="ghost" className="h-8 px-3 text-danger" onClick={() => remove(c.id)}>Delete</Button></Td></tr>
          ))}
        </Table>
      )}
    </>
  );
}
