"use client";

import { useState } from "react";
import { Table, Td } from "@/components/admin/bits";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Badge, ErrorNote, Loading } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { useApi } from "@/lib/use-api";

type M = { id: string; name: string; description: string | null; colors: string[]; active: boolean };

export default function AdminMaterials() {
  const { data, error, loading, reload } = useApi<{ materials: M[] }>("/admin/materials");
  const [err, setErr] = useState<string>();
  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setErr(undefined);
    try {
      await api("/admin/materials", { method: "POST", body: { name: String(f.get("name")), description: String(f.get("description") ?? ""), colors: String(f.get("colors") ?? "").split(",").map((c) => c.trim()).filter(Boolean) } });
      form.reset(); reload();
    } catch (x) { setErr(errorMessage(x)); }
  }
  async function toggle(m: M) {
    try { await api(`/admin/materials/${m.id}/active`, { method: "POST", body: { active: !m.active } }); reload(); } catch (x) { setErr(errorMessage(x)); }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Materials</h1>
      <p className="mt-2 max-w-xl text-sm text-fg-muted">Materials and colours customers can choose when ordering a print. If none are active, the order form asks for free text.</p>
      <form onSubmit={add} className="my-6 grid max-w-2xl gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required placeholder="PLA" />
        <Field label="Colours" name="colors" placeholder="Black, White, Grey" hint="Comma separated." />
        <div className="sm:col-span-2"><Field label="Description" name="description" /></div>
        <div><Button type="submit">Add material</Button></div>
      </form>
      <ErrorNote message={err} />
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : (
        <Table head={["Material", "Colours", "Status", ""]}>
          {data?.materials.map((m) => (
            <tr key={m.id}><Td className="font-medium">{m.name}</Td><Td>{m.colors.join(", ") || "-"}</Td><Td><Badge tone={m.active ? "accent" : "neutral"}>{m.active ? "Active" : "Hidden"}</Badge></Td>
              <Td><Button variant="secondary" className="h-8 px-3" onClick={() => toggle(m)}>{m.active ? "Disable" : "Enable"}</Button></Td></tr>
          ))}
        </Table>
      )}
    </>
  );
}
