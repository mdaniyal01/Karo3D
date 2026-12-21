"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";
import { directUpload } from "@/lib/direct-upload";
import { useDirectUpload } from "@/lib/use-config";
import type { GizmoMode } from "./editor-scene";
import { Ico } from "./icons";
import { baseSize, bytesToBase64, centred, combine, deserialize, exportStl, serialize, sizeOf, type CsgOp, type EObj, type Kind, type ProjectJson, type Vec3 } from "./geometry";

const Scene = dynamic(() => import("./editor-scene"), { ssr: false, loading: () => <div className="flex h-full items-center justify-center text-sm text-fg-subtle">Loading 3D workspace…</div> });

type History = { past: EObj[][]; present: EObj[]; future: EObj[][] };
const SHAPES: { kind: Exclude<Kind, "mesh">; label: string; size: Vec3 }[] = [
  { kind: "cube", label: "Cube", size: [20, 20, 20] }, { kind: "sphere", label: "Sphere", size: [20, 20, 20] },
  { kind: "cylinder", label: "Cylinder", size: [20, 20, 20] }, { kind: "cone", label: "Cone", size: [20, 20, 20] },
  { kind: "torus", label: "Torus", size: [30, 30, 30] },
];
const round = (n: number) => Math.round(n * 100) / 100;
let counter = 0;
const uid = () => `o${Date.now().toString(36)}${(counter++).toString(36)}`;

const iconBtn = "inline-flex h-9 items-center justify-center gap-1.5 rounded-control border border-line-strong bg-surface-2 px-3 text-sm hover:bg-surface-3 disabled:pointer-events-none disabled:opacity-40";
const numInput = "h-8 w-full rounded-control border border-line-strong bg-surface-1 px-2 text-sm outline-none focus:border-accent";

export default function Studio() {
  const { user } = useAuth();
  const direct = useDirectUpload();
  const router = useRouter();
  const params = useSearchParams();
  const modelParam = params.get("model");

  const [hist, setHist] = useState<History>({ past: [], present: [], future: [] });
  const [sel, setSel] = useState<string[]>([]);
  const [mode, setMode] = useState<GizmoMode>("translate");
  const [pro, setPro] = useState(false);
  const [ortho, setOrtho] = useState(false);
  const [snapOn, setSnapOn] = useState(false);
  const [title, setTitle] = useState("Untitled design");
  const [modelId, setModelId] = useState<string | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const lastEdit = useRef<{ key: string; t: number }>({ key: "", t: 0 });
  const loadedFor = useRef<string | null>(null);

  const loadingModel = !!modelParam && user !== null && modelId !== modelParam && !loadFailed;
  const objs = hist.present;
  const selected = sel.length === 1 ? objs.find((o) => o.id === sel[0]) : undefined;

  const commit = useCallback((next: EObj[], coalesce?: string) => {
    setHist((h) => {
      const now = Date.now();
      const same = coalesce && lastEdit.current.key === coalesce && now - lastEdit.current.t < 900;
      lastEdit.current = { key: coalesce ?? "", t: now };
      return same ? { ...h, present: next } : { past: [...h.past, h.present].slice(-100), present: next, future: [] };
    });
  }, []);
  const undo = useCallback(() => setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1]!, future: [h.present, ...h.future] } : h)), []);
  const redo = useCallback(() => setHist((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1) } : h)), []);

  // open an existing design
  useEffect(() => {
    if (!modelParam || loadedFor.current === modelParam || user === undefined) return;
    if (user === null) return;
    loadedFor.current = modelParam;
    api<{ title: string; project: ProjectJson }>(`/models/${modelParam}/project`)
      .then((r) => { setHist({ past: [], present: deserialize(r.project), future: [] }); setTitle(r.title); setModelId(modelParam); })
      .catch((e) => { setLoadFailed(true); setStatus({ ok: false, text: errorMessage(e) }); });
  }, [modelParam, user]);

  function addShape(s: (typeof SHAPES)[number]) {
    const n = objs.length;
    const o: EObj = { id: uid(), name: s.label, kind: s.kind, position: [((n % 5) - 2) * 30, 0, Math.floor(n / 5) * 30], rotation: [0, 0, 0], scale: s.size, color: "#c9ced3" };
    o.position[1] = sizeOf(o)[1] / 2;
    commit([...objs, o]);
    setSel([o.id]);
  }
  const patch = (id: string, p: Partial<EObj>, key?: string) => commit(objs.map((o) => (o.id === id ? { ...o, ...p } : o)), key);

  function remove() {
    if (!sel.length) return;
    commit(objs.filter((o) => !sel.includes(o.id)));
    setSel([]);
  }
  function duplicate() {
    const copies = objs.filter((o) => sel.includes(o.id)).map((o) => ({
      ...o, id: uid(), name: `${o.name} copy`, position: [o.position[0] + 10, o.position[1], o.position[2] + 10] as Vec3, geometry: o.geometry?.clone(),
    }));
    if (!copies.length) return;
    commit([...objs, ...copies]);
    setSel(copies.map((c) => c.id));
  }
  function doCombine(op: CsgOp) {
    const chosen = sel.map((id) => objs.find((o) => o.id === id)!).filter(Boolean);
    try {
      const { geometry, center } = centred(combine(chosen, op));
      const name = op === "union" ? "Combined" : op === "subtract" ? "Cut" : "Overlap";
      const o: EObj = { id: uid(), name, kind: "mesh", position: center, rotation: [0, 0, 0], scale: [1, 1, 1], color: chosen[0]!.color, geometry };
      commit([...objs.filter((x) => !sel.includes(x.id)), o]);
      setSel([o.id]);
      setStatus(null);
    } catch (e) {
      setStatus({ ok: false, text: e instanceof Error ? e.message : "Could not combine these shapes." });
    }
  }

  function download() {
    if (!objs.length) return;
    const blob = new Blob([exportStl(objs)], { type: "model/stl" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title.trim().replace(/[^\w-]+/g, "-") || "design"}.stl`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function save() {
    if (!objs.length) { setStatus({ ok: false, text: "Add at least one shape first." }); return; }
    if (!user) { setStatus({ ok: false, text: "Sign in to save your design." }); return; }
    setBusy(true); setStatus(null);
    try {
      const design = { project: serialize(objs), stlBase64: bytesToBase64(new Uint8Array(exportStl(objs))) };
      const body = direct
        ? { title: title.trim(), uploadKey: await directUpload(new Blob([JSON.stringify(design)], { type: "application/json" }), "editor", "json", "application/json") }
        : { title: title.trim(), ...design };
      const r = modelId
        ? await api<{ model: { id: string; slug: string } }>(`/models/${modelId}/editor`, { method: "PUT", body })
        : await api<{ model: { id: string; slug: string } }>("/models/editor", { method: "POST", body });
      setModelId(r.model.id); setSlug(r.model.slug);
      loadedFor.current = r.model.id;
      router.replace(`/create/studio?model=${r.model.id}`);
      setStatus({ ok: true, text: "Saved to your studio." });
    } catch (e) { setStatus({ ok: false, text: errorMessage(e) }); }
    setBusy(false);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); duplicate(); }
      else if (e.key === "Delete" || e.key === "Backspace") remove();
      else if (!mod && e.key.toLowerCase() === "w") setMode("translate");
      else if (!mod && e.key.toLowerCase() === "e") setMode("rotate");
      else if (!mod && e.key.toLowerCase() === "r") setMode("scale");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onSelect = (id: string | null, additive: boolean) =>
    setSel((s) => (id === null ? [] : additive ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : [id]));

  const setSize = (o: EObj, axis: 0 | 1 | 2, v: number) => {
    if (!(v >= 0.1)) return;
    const b = baseSize(o);
    const scale = [...o.scale] as Vec3;
    scale[axis] = v / b[axis];
    patch(o.id, { scale }, `size-${o.id}-${axis}`);
  };
  const setVec = (o: EObj, field: "position" | "rotation", axis: 0 | 1 | 2, v: number) => {
    if (!Number.isFinite(v)) return;
    const next = [...o[field]] as Vec3;
    next[axis] = v;
    patch(o.id, { [field]: next }, `${field}-${o.id}-${axis}`);
  };

  const toolbar = (
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-1 px-3 py-2">
      <input aria-label="Design title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 w-48 rounded-control border border-line-strong bg-bg px-3 text-sm outline-none focus:border-accent" />
      <button className={iconBtn} onClick={undo} disabled={!hist.past.length} title="Undo (Ctrl+Z)" aria-label="Undo">{Ico.undo}<span className="hidden xl:inline">Undo</span></button>
      <button className={iconBtn} onClick={redo} disabled={!hist.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo">{Ico.redo}<span className="hidden xl:inline">Redo</span></button>
      <span className="mx-1 h-5 w-px bg-line" />
      {(["translate", "rotate", "scale"] as const).map((m, i) => (
        <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} title={`${m} (${"WER"[i]})`} aria-label={m === "translate" ? "Move" : m === "rotate" ? "Rotate" : "Scale"} className={`${iconBtn} ${mode === m ? "!border-accent !text-accent" : ""}`}>{m === "translate" ? Ico.move : m === "rotate" ? Ico.rotate : Ico.scale}<span className="hidden xl:inline">{m === "translate" ? "Move" : m === "rotate" ? "Rotate" : "Scale"}</span></button>
      ))}
      <span className="mx-1 h-5 w-px bg-line" />
      <button className={iconBtn} onClick={duplicate} disabled={!sel.length} title="Duplicate (Ctrl+D)" aria-label="Duplicate">{Ico.copy}<span className="hidden xl:inline">Duplicate</span></button>
      <button className={iconBtn} onClick={remove} disabled={!sel.length} title="Delete" aria-label="Delete">{Ico.trash}<span className="hidden xl:inline">Delete</span></button>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button role="switch" aria-checked={pro} onClick={() => setPro(!pro)} className={`${iconBtn} ${pro ? "!border-accent !text-accent" : ""}`}>{pro ? "Pro mode" : "Beginner mode"}</button>
        <button className={iconBtn} onClick={download} disabled={!objs.length} aria-label="Export STL">{Ico.download}<span className="hidden sm:inline">Export STL</span></button>
        <Button onClick={save} disabled={busy || direct === undefined}>{busy ? "Saving…" : modelId ? "Save changes" : "Save"}</Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100dvh-56px)] flex-col">
      {toolbar}
      {status && (
        <p role={status.ok ? "status" : "alert"} className={`border-b border-line px-4 py-2 text-sm ${status.ok ? "text-accent" : "text-danger"}`}>
          {status.text} {status.ok && slug && <Link href={`/models/${slug}`} className="underline underline-offset-4">Open model page</Link>}
          {!user && !status.ok && <> <Link href="/login" className="underline underline-offset-4">Sign in</Link></>}
        </p>
      )}
      <div className="grid flex-1 lg:grid-cols-[220px_1fr_280px]">
        <aside className="order-2 space-y-6 border-line p-4 lg:order-1 lg:border-r">
          <section>
            <h2 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-fg-subtle">Add a shape</h2>
            <div className="grid grid-cols-2 gap-2">{SHAPES.map((s) => <button key={s.kind} onClick={() => addShape(s)} className={iconBtn}>{s.label}</button>)}</div>
          </section>
          <section>
            <h2 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-fg-subtle">Combine</h2>
            <p className="mb-2 text-xs text-fg-subtle">Select two or more shapes (Shift+click). For Cut, the first selected shape is kept and the others are removed from it.</p>
            <div className="flex flex-wrap gap-2">
              <button className={iconBtn} disabled={sel.length < 2} onClick={() => doCombine("union")}>Join</button>
              <button className={iconBtn} disabled={sel.length < 2} onClick={() => doCombine("subtract")}>Cut out</button>
              {pro && <button className={iconBtn} disabled={sel.length < 2} onClick={() => doCombine("intersect")}>Overlap only</button>}
            </div>
          </section>
          <section>
            <h2 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-fg-subtle">Objects ({objs.length})</h2>
            {objs.length === 0 ? <p className="text-xs text-fg-subtle">Nothing yet. Add a shape to begin.</p> : (
              <ul className="space-y-1">
                {objs.map((o) => (
                  <li key={o.id}><button onClick={(e) => onSelect(o.id, e.shiftKey || e.ctrlKey || e.metaKey)} className={`w-full truncate rounded-control px-2 py-1.5 text-left text-sm ${sel.includes(o.id) ? "bg-surface-3 text-fg" : "text-fg-muted hover:bg-surface-2"}`}>{o.name}</button></li>
                ))}
              </ul>
            )}
          </section>
          <details className="text-xs text-fg-subtle">
            <summary className="cursor-pointer">Not built yet</summary>
            <p className="mt-2">Text objects, sketches, extrude, revolve, loft, fillet, chamfer, groups and modelling history are planned. Combined shapes are baked into a mesh and cannot be un-combined except with Undo.</p>
          </details>
        </aside>

        <div className="relative order-1 h-[55vh] min-h-80 bg-bg lg:order-2 lg:h-auto">
          {loadingModel ? <div className="flex h-full items-center justify-center text-sm text-fg-muted">Opening your design…</div> : (
            <Scene objects={objs} selectedIds={sel} mode={mode} ortho={pro && ortho} snap={{ on: pro && snapOn, move: 5, rotate: 15, scale: 0.1 }}
              onSelect={onSelect} onTransformEnd={(id, t) => patch(id, t)} />
          )}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-2 font-mono text-[11px] text-fg-muted">
            <span className="rounded-control border border-line-strong bg-bg/70 px-2 py-1 backdrop-blur">{objs.length} {objs.length === 1 ? "object" : "objects"}</span>
            {selected && <span className="rounded-control border border-line-strong bg-bg/70 px-2 py-1 backdrop-blur">{selected.name} · {sizeOf(selected).map((v) => round(v)).join(" × ")} mm</span>}
            <span className="rounded-control border border-line-strong bg-bg/70 px-2 py-1 backdrop-blur">grid 10 mm · Y up</span>
          </div>
        </div>

        <aside className="order-3 space-y-4 border-line p-4 lg:border-l">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">Properties</h2>
          {!selected ? <p className="text-sm text-fg-subtle">{sel.length > 1 ? `${sel.length} shapes selected.` : "Select a shape to edit it."}</p> : (
            <div className="space-y-4">
              <label className="block text-sm">Name<input className={`${numInput} mt-1`} value={selected.name} onChange={(e) => patch(selected.id, { name: e.target.value }, `name-${selected.id}`)} /></label>
              <label className="block text-sm">Colour<input type="color" className="mt-1 block h-8 w-full rounded-control border border-line-strong bg-surface-1" value={selected.color} onChange={(e) => patch(selected.id, { color: e.target.value }, `color-${selected.id}`)} /></label>
              <fieldset><legend className="mb-1 text-sm">Size (mm)</legend>
                <div className="grid grid-cols-3 gap-2">{(["X", "Y", "Z"] as const).map((a, i) => (
                  <label key={a} className="text-xs text-fg-subtle">{a}<input type="number" step="0.5" min="0.1" className={numInput} value={round(sizeOf(selected)[i])} onChange={(e) => setSize(selected, i as 0 | 1 | 2, e.target.valueAsNumber)} /></label>
                ))}</div></fieldset>
              {pro && (
                <>
                  {(["position", "rotation"] as const).map((f) => (
                    <fieldset key={f}><legend className="mb-1 text-sm">{f === "position" ? "Position (mm)" : "Rotation (degrees)"}</legend>
                      <div className="grid grid-cols-3 gap-2">{(["X", "Y", "Z"] as const).map((a, i) => (
                        <label key={a} className="text-xs text-fg-subtle">{a}<input type="number" step={f === "position" ? 1 : 5} className={numInput} value={round(selected[f][i])} onChange={(e) => setVec(selected, f, i as 0 | 1 | 2, e.target.valueAsNumber)} /></label>
                      ))}</div></fieldset>
                  ))}
                  <p className="text-xs text-fg-subtle">Y is up. The print bed is the grid at Y = 0.</p>
                </>
              )}
            </div>
          )}
          {pro && (
            <div className="space-y-2 border-t border-line pt-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={ortho} onChange={(e) => setOrtho(e.target.checked)} /> Orthographic camera</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={snapOn} onChange={(e) => setSnapOn(e.target.checked)} /> Snap (5 mm, 15°, 0.1×)</label>
            </div>
          )}
          <p className="border-t border-line pt-4 text-xs text-fg-subtle">Shortcuts: W move, E rotate, R scale, Delete, Ctrl+Z undo, Ctrl+D duplicate. Overlapping shapes are exported as separate shells. Use Join to merge them before printing.</p>
        </aside>
      </div>
    </div>
  );
}
