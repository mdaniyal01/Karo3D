"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Table, Td } from "@/components/admin/bits";
import { Button } from "@/components/ui/button";
import { Badge, ErrorNote, Loading } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { dateShort } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type U = { id: string; email: string; username: string; role: string; status: string; createdAt: string };

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [q, setQ] = useState("");
  const { data, error, loading, reload } = useApi<{ users: U[] }>(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  const [err, setErr] = useState<string>();
  async function set(id: string, body: object) {
    setErr(undefined);
    try { await api(`/admin/users/${id}`, { method: "POST", body }); reload(); } catch (e) { setErr(errorMessage(e)); }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
      <form className="my-5" onSubmit={(e) => { e.preventDefault(); setQ(String(new FormData(e.currentTarget).get("q") ?? "")); }}>
        <input name="q" type="search" placeholder="Search email or username" aria-label="Search users" className="h-10 w-72 rounded-control border border-line-strong bg-surface-1 px-3 text-sm outline-none focus:border-accent" />
      </form>
      <ErrorNote message={err} />
      {loading && !data ? <Loading /> : error ? <ErrorNote message={error.message} /> : (
        <Table head={["User", "Email", "Role", "Status", "Joined", "Actions"]}>
          {data?.users.map((u) => (
            <tr key={u.id}>
              <Td>@{u.username}</Td><Td>{u.email}</Td><Td><Badge tone={u.role === "admin" ? "accent" : "neutral"}>{u.role}</Badge></Td>
              <Td><Badge tone={u.status === "suspended" ? "danger" : "neutral"}>{u.status}</Badge></Td><Td>{dateShort(u.createdAt)}</Td>
              <Td>{u.id === me?.id ? <span className="text-fg-subtle">You</span> : (
                <span className="flex gap-2">
                  <Button variant="ghost" className="h-8 px-3" onClick={async () => {
                    try { const r = await api<{ url: string }>(`/admin/users/${u.id}/reset-link`, { method: "POST" }); window.prompt("Send this one-hour password reset link to the user (copy it):", r.url); }
                    catch (e) { setErr(errorMessage(e)); }
                  }}>Reset link</Button>
                  <Button variant="secondary" className="h-8 px-3" onClick={() => set(u.id, { status: u.status === "active" ? "suspended" : "active" })}>{u.status === "active" ? "Suspend" : "Reactivate"}</Button>
                  <select aria-label={`Role for ${u.username}`} value={u.role} onChange={(e) => set(u.id, { role: e.target.value })} className="h-8 rounded-control border border-line-strong bg-surface-1 px-2 text-sm">
                    <option value="user">user</option><option value="designer">designer</option><option value="admin">admin</option>
                  </select>
                </span>
              )}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
