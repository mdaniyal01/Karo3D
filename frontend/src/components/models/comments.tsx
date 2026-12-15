"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ErrorNote, Loading, TextArea } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type C = { id: string; body: string; username: string; userId: string; createdAt: string };

export function Comments({ modelId, canComment, onChange }: { modelId: string; canComment: boolean; onChange: () => void }) {
  const { user } = useAuth();
  const { data, loading, reload } = useApi<{ comments: C[] }>(`/models/${modelId}/comments`);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function post(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = String(new FormData(form).get("body") ?? "");
    setBusy(true); setError(undefined);
    try {
      await api(`/models/${modelId}/comments`, { method: "POST", body: { body } });
      form.reset(); reload(); onChange();
    } catch (err) { setError(errorMessage(err)); }
    setBusy(false);
  }

  async function remove(id: string) {
    await api(`/comments/${id}`, { method: "DELETE" }).catch(() => {});
    reload(); onChange();
  }

  return (
    <section aria-labelledby="comments-h">
      <h2 id="comments-h" className="text-lg font-medium">Comments</h2>
      {canComment && (user ? (
        <form onSubmit={post} className="mt-4 flex flex-col gap-3">
          <TextArea label="Add a comment" name="body" maxLength={1000} required />
          <ErrorNote message={error} />
          <div><Button type="submit" disabled={busy}>{busy ? "Posting…" : "Post comment"}</Button></div>
        </form>
      ) : (
        <p className="mt-3 text-sm text-fg-muted"><Link href="/login" className="underline underline-offset-4 hover:text-accent">Sign in</Link> to comment.</p>
      ))}
      {loading && !data ? <Loading /> : (
        <ul className="mt-6 divide-y divide-line">
          {data?.comments.length === 0 && <li className="py-4 text-sm text-fg-muted">No comments yet.</li>}
          {data?.comments.map((c) => (
            <li key={c.id} className="py-4">
              <div className="flex items-center justify-between text-sm">
                <span><Link href={`/u/${c.username}`} className="font-medium hover:text-accent">@{c.username}</Link> <span className="text-fg-subtle">{dateTime(c.createdAt)}</span></span>
                {user && (user.id === c.userId || user.role === "admin") && <button type="button" onClick={() => remove(c.id)} className="text-xs text-fg-muted hover:text-danger">Delete</button>}
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm text-fg-muted">{c.body}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
