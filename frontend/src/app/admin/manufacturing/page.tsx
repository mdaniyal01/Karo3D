"use client";

import Link from "next/link";
import { useState } from "react";
import { Stat, Table, Td } from "@/components/admin/bits";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, EmptyState, ErrorNote, Loading, Select } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type Printer = { id: string; name: string; model: string | null; status: "active" | "maintenance" | "offline"; materials: string[]; buildVolume: string | null; currentJob: string | null };
type Job = { id: string; title: string; status: string; printerId: string | null; printer: string | null; orderId: string | null; requestId: string | null; estimatedMinutes: number | null; estimatedGrams: number | null; actualGrams: number | null; failureReason: string | null; startedAt: string | null; estimatedFinish: string | null };
type Stats = { printersActive: number; printersTotal: number; queued: number; printing: number; completed: number; failed: number; gramsUsed: number; failureRatePercent: number | null };
const tone = { queued: "neutral", printing: "accent", completed: "accent", failed: "danger", cancelled: "neutral" } as const;

export default function AdminManufacturing() {
  const stats = useApi<{ stats: Stats }>("/admin/manufacturing/stats");
  const printers = useApi<{ printers: Printer[] }>("/admin/printers");
  const jobs = useApi<{ jobs: Job[] }>("/admin/jobs");
  const [err, setErr] = useState<string>();
  const refresh = () => { stats.reload(); printers.reload(); jobs.reload(); };

  async function run(fn: () => Promise<unknown>) {
    setErr(undefined);
    try { await fn(); refresh(); } catch (e) { setErr(errorMessage(e)); }
  }
  const addPrinter = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    const list = (k: string) => String(f.get(k) ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    void run(async () => { await api("/admin/printers", { method: "POST", body: { name: String(f.get("name")), model: String(f.get("model") ?? ""), buildVolume: String(f.get("buildVolume") ?? ""), materials: list("materials"), colors: list("colors") } }); form.reset(); });
  };
  const addJob = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form);
    const num = (k: string) => (String(f.get(k) ?? "") ? Number(f.get(k)) : undefined);
    void run(async () => { await api("/admin/jobs", { method: "POST", body: { title: String(f.get("title")), printerId: String(f.get("printerId") ?? "") || undefined, estimatedMinutes: num("minutes"), estimatedGrams: num("grams") } }); form.reset(); });
  };
  const act = (id: string, action: string, extra: object = {}) => run(() => api(`/admin/jobs/${id}`, { method: "POST", body: { action, ...extra } }));

  const s = stats.data?.stats;
  if (printers.loading && !printers.data) return <Loading />;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Manufacturing</h1>
      {s && (
        <div className="mt-6 grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Printers active" value={`${s.printersActive}/${s.printersTotal}`} /><Stat label="Queued" value={s.queued} /><Stat label="Printing" value={s.printing} />
          <Stat label="Completed" value={s.completed} /><Stat label="Failed" value={s.failed} hint={s.failureRatePercent == null ? "No finished jobs yet" : `${s.failureRatePercent}% failure rate`} /><Stat label="Filament used" value={`${s.gramsUsed} g`} />
        </div>
      )}
      <div className="mt-4"><ErrorNote message={err} /></div>

      <h2 className="mb-3 mt-10 font-medium">Printers</h2>
      {printers.data?.printers.length ? (
        <Table head={["Printer", "Materials", "Build volume", "Now printing", "Status"]}>
          {printers.data.printers.map((p) => (
            <tr key={p.id}><Td className="font-medium">{p.name}{p.model && <span className="text-fg-subtle"> · {p.model}</span>}</Td><Td>{p.materials.join(", ") || "-"}</Td><Td>{p.buildVolume ?? "-"}</Td><Td>{p.currentJob ?? "Idle"}</Td>
              <Td><select aria-label={`Status of ${p.name}`} value={p.status} onChange={(e) => run(() => api(`/admin/printers/${p.id}`, { method: "POST", body: { status: e.target.value } }))} className="h-8 rounded-control border border-line-strong bg-surface-1 px-2 text-sm">
                <option value="active">Active</option><option value="maintenance">Maintenance</option><option value="offline">Offline</option></select></Td></tr>
          ))}
        </Table>
      ) : <EmptyState title="No printers yet">Add your printer below to start a print queue.</EmptyState>}
      <form onSubmit={addPrinter} className="mt-4 grid max-w-3xl gap-4 sm:grid-cols-3">
        <Field label="Name" name="name" required placeholder="Bambu P1S" /><Field label="Model" name="model" /><Field label="Build volume" name="buildVolume" placeholder="256 × 256 × 256 mm" />
        <Field label="Materials" name="materials" placeholder="PLA, PETG" hint="Comma separated." /><Field label="Colours" name="colors" placeholder="Black, White" />
        <div className="self-end"><Button type="submit" variant="secondary">Add printer</Button></div>
      </form>

      <h2 className="mb-3 mt-12 font-medium">Print queue</h2>
      {jobs.data?.jobs.length ? (
        <Table head={["Job", "Printer", "Estimate", "Status", ""]}>
          {jobs.data.jobs.map((j) => (
            <tr key={j.id}>
              <Td><span className="font-medium">{j.title}</span>
                {(j.orderId || j.requestId) && <Link className="ml-2 text-xs text-fg-subtle underline underline-offset-4 hover:text-accent" href={j.orderId ? `/admin/orders/${j.orderId}` : `/admin/requests/${j.requestId}`}>{j.orderId ? "order" : "request"}</Link>}
                {j.failureReason && <p className="text-xs text-danger">{j.failureReason}</p>}</Td>
              <Td>{j.printer ?? "-"}</Td>
              <Td>{j.estimatedMinutes ? `${j.estimatedMinutes} min` : "-"}{j.estimatedGrams ? `, ${j.estimatedGrams} g` : ""}{j.estimatedFinish && <p className="text-xs text-fg-subtle">done about {dateTime(j.estimatedFinish)}</p>}</Td>
              <Td><Badge tone={tone[j.status as keyof typeof tone]}>{j.status}</Badge></Td>
              <Td>
                <span className="flex flex-wrap gap-2">
                  {j.status === "queued" && (
                    <>
                      <select aria-label={`Printer for ${j.title}`} defaultValue={j.printerId ?? ""} id={`pr-${j.id}`} className="h-8 rounded-control border border-line-strong bg-surface-1 px-2 text-sm">
                        <option value="">Choose printer</option>{printers.data?.printers.filter((p) => p.status === "active").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                      <Button className="h-8 px-3" onClick={() => act(j.id, "start", { printerId: (document.getElementById(`pr-${j.id}`) as HTMLSelectElement).value || undefined })}>Start</Button>
                    </>
                  )}
                  {j.status === "printing" && (<>
                    <Button className="h-8 px-3" onClick={() => { const g = window.prompt("Filament used in grams (optional)", String(j.estimatedGrams ?? "")); if (g !== null) void act(j.id, "complete", g ? { actualGrams: Number(g) } : {}); }}>Complete</Button>
                    <Button variant="ghost" className="h-8 px-3 text-danger" onClick={() => { const r = window.prompt("What went wrong?"); if (r) void act(j.id, "fail", { failureReason: r }); }}>Failed</Button>
                  </>)}
                  {["failed", "cancelled"].includes(j.status) && <Button variant="secondary" className="h-8 px-3" onClick={() => act(j.id, "requeue")}>Queue again</Button>}
                  {["queued", "printing"].includes(j.status) && <Button variant="ghost" className="h-8 px-3" onClick={() => act(j.id, "cancel")}>Cancel</Button>}
                </span>
              </Td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState title="The queue is empty">Add an approved order to the queue from its admin page, or create a job below.</EmptyState>}
      <form onSubmit={addJob} className="mt-4 grid max-w-3xl gap-4 sm:grid-cols-4">
        <Field label="Job title" name="title" required />
        <Select label="Printer" name="printerId"><option value="">Choose later</option>{printers.data?.printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Field label="Minutes" name="minutes" type="number" min={1} /><Field label="Grams" name="grams" type="number" min={1} />
        <div><Button type="submit" variant="secondary">Add job</Button></div>
      </form>
    </>
  );
}
