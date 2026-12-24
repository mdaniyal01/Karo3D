"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Comments } from "@/components/models/comments";
import { OwnerPanel } from "@/components/models/owner-panel";
import { Badge, Loading } from "@/components/ui/misc";
import { Button, LinkButton } from "@/components/ui/button";
import { LazyViewer } from "@/components/viewer/lazy-viewer";
import { API_BASE, api, errorMessage } from "@/lib/api";
import { dateShort, dims, fileSize } from "@/lib/format";
import type { ModelDetail } from "@/lib/types";
import { useApi } from "@/lib/use-api";

type Detail = {
  model: ModelDetail;
  files: { kind: string; format: string; sizeBytes: number }[];
  viewer: { liked: boolean; bookmarked: boolean; isOwner: boolean; isAdmin: boolean };
  remixOf: { slug: string; title: string; ownerUsername: string } | null;
};

export default function ModelPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const { data, error, loading, reload } = useApi<Detail>(`/models/${slug}`);
  const [msg, setMsg] = useState<string>();
  const [reported, setReported] = useState(false);

  if (loading && !data) return <Loading />;
  if (error || !data) {
    return (
      <main className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6">
        <h1 className="text-2xl font-semibold">{error?.status === 404 ? "Model not found" : "Could not load this model"}</h1>
        <p className="mt-2 text-fg-muted">{error?.status === 404 ? "It may be private, removed, or the link is wrong." : error?.message}</p>
        <div className="mt-6"><LinkButton href="/explore" variant="secondary">Back to Explore</LinkButton></div>
      </main>
    );
  }

  const { model: m, viewer, files, remixOf } = data;
  const original = files.find((f) => f.kind === "original");
  const canDownload = viewer.isOwner || viewer.isAdmin || m.allowDownload === "free";
  const canPrint = viewer.isOwner || m.allowPrinting === "anyone";
  const isPublic = m.visibility === "public";

  async function toggle(kind: "like" | "bookmark", on: boolean) {
    if (!user) { router.push("/login"); return; }
    setMsg(undefined);
    try { await api(`/models/${m.id}/${kind}`, { method: on ? "DELETE" : "POST" }); reload(); }
    catch (e) { setMsg(errorMessage(e)); }
  }

  async function remix() {
    if (!user) { router.push("/login"); return; }
    setMsg(undefined);
    try {
      const r = await api<{ model: { slug: string } }>(`/models/${m.id}/remix`, { method: "POST" });
      router.push(`/models/${r.model.slug}`);
    } catch (e) { setMsg(errorMessage(e)); }
  }

  async function share() {
    try { await navigator.clipboard.writeText(window.location.href); setMsg("Link copied."); }
    catch { setMsg("Copy the address from your browser to share this model."); }
  }

  async function report() {
    const reason = window.prompt("Why are you reporting this model? Type one of: copyright, inappropriate, spam, other", "copyright");
    if (!reason) return;
    try { await api("/reports", { method: "POST", body: { modelId: m.id, reason: reason.trim().toLowerCase() } }); setReported(true); }
    catch (e) { setMsg(errorMessage(e)); }
  }

  const s = m.stats;

  return (
    <main className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <div className="relative aspect-[16/10] overflow-hidden rounded-panel border border-line bg-[radial-gradient(ellipse_at_50%_30%,#171c20_0%,#0e1012_75%)] shadow-[0_30px_80px_-40px_rgba(0,0,0,0.8)]">
            {m.hasPreview ? <LazyViewer src={`/models/${m.id}/preview`} autoRotate toolbar className="!bg-transparent" /> : (
              <div className="flex h-full items-center justify-center px-6 text-center text-sm text-fg-muted">A 3D preview is not available for this file format yet. The file is stored and our team can open it.</div>
            )}
            {m.dimensionsMm && <span className="pointer-events-none absolute bottom-3 left-3 rounded-control border border-line-strong bg-bg/70 px-2 py-1 font-mono text-[11px] text-fg-muted backdrop-blur">{dims(m.dimensionsMm)}</span>}
          </div>
          <p className="mt-2 text-xs text-fg-subtle">Drag to rotate, scroll to zoom. The preview is for viewing only and does not prove the model can be printed.</p>
        </div>

        <aside className="flex flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div>
            <div className="flex flex-wrap gap-1.5">
              {m.visibility !== "public" && <Badge tone="warn">{m.visibility === "private" ? "Private" : "Unlisted"}</Badge>}
              {m.hiddenByAdmin && <Badge tone="danger">Hidden by moderators</Badge>}
              {m.category && <Badge>{m.category}</Badge>}
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight">{m.title}</h1>
            <p className="mt-1 text-sm text-fg-muted">by <Link href={`/u/${m.ownerUsername}`} className="text-fg hover:text-accent">@{m.ownerUsername}</Link>{m.publishedAt && <> · {dateShort(m.publishedAt)}</>}</p>
            {remixOf && <p className="mt-2 text-sm text-fg-muted">Remixed from <Link href={`/models/${remixOf.slug}`} className="text-fg hover:text-accent">{remixOf.title}</Link> by @{remixOf.ownerUsername}</p>}
            {m.description && <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">{m.description}</p>}
            {m.tags.length > 0 && <p className="mt-3 flex flex-wrap gap-2 text-sm text-fg-subtle">{m.tags.map((t) => <Link key={t} href={`/explore?q=${t}`} className="hover:text-accent">#{t}</Link>)}</p>}
          </div>

          <div className="flex flex-wrap gap-2">
            {viewer.isOwner && m.source === "editor" && <LinkButton href={`/create/studio?model=${m.id}`} variant="secondary">Edit in studio</LinkButton>}
            {canPrint && <LinkButton href={`/orders/new?model=${m.slug}`}>Print this model</LinkButton>}
            {canDownload && original && <a className="inline-flex h-10 items-center justify-center rounded-control border border-line-strong bg-surface-2 px-4 text-sm font-medium hover:bg-surface-3" href={`${API_BASE}/models/${m.id}/download`}>Download {original.format.toUpperCase()}</a>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => toggle("like", viewer.liked)} disabled={!isPublic} aria-pressed={viewer.liked}>{viewer.liked ? "Liked" : "Like"} · {m.likes}</Button>
            <Button variant="secondary" onClick={() => toggle("bookmark", viewer.bookmarked)} disabled={!isPublic} aria-pressed={viewer.bookmarked}>{viewer.bookmarked ? "Saved" : "Save"}</Button>
            {m.allowRemix && isPublic && !viewer.isOwner && <Button variant="secondary" onClick={remix}>Remix</Button>}
            <Button variant="ghost" onClick={share}>Share</Button>
            {user && !viewer.isOwner && isPublic && <Button variant="ghost" onClick={report} disabled={reported}>{reported ? "Reported" : "Report"}</Button>}
          </div>
          {msg && <p role="status" className="text-sm text-fg-muted">{msg}</p>}
          {!canPrint && <p className="text-sm text-fg-subtle">The creator has not made this model available for printing.</p>}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-panel border border-line bg-surface-1 p-4 text-sm">
            <dt className="text-fg-muted">Size</dt><dd>{dims(m.dimensionsMm)}</dd>
            <dt className="text-fg-muted">Triangles</dt><dd>{s?.triangles?.toLocaleString() ?? "Not checked"}</dd>
            <dt className="text-fg-muted">Watertight</dt>
            <dd>{s?.closedMesh === true ? "Yes (basic check)" : s?.closedMesh === false ? <span className="text-warn">No, may need repair</span> : "Not checked"}</dd>
            <dt className="text-fg-muted">Licence</dt><dd>{m.licence || "Not specified"}</dd>
            {original && <><dt className="text-fg-muted">Original file</dt><dd>{viewer.isOwner || viewer.isAdmin ? `${original.format.toUpperCase()}, ${fileSize(original.sizeBytes)}` : "Held by the creator"}</dd></>}
          </dl>
          {s && s.warnings.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-xs text-fg-muted">{s.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          )}
          {(viewer.isOwner) && <OwnerPanel model={m} onSaved={reload} />}
        </aside>
        <div className="min-w-0 lg:col-start-1 lg:row-start-2"><Comments modelId={m.id} canComment={isPublic} onChange={reload} /></div>
      </div>
    </main>
  );
}
