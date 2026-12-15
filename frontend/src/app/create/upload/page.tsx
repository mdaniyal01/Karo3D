"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useRequireUser } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ErrorNote, Loading, Select, TextArea } from "@/components/ui/misc";
import { ApiError, api } from "@/lib/api";
import { fileSize } from "@/lib/format";
import { CATEGORIES } from "@/lib/types";

const ACCEPT = ".stl,.3mf,.obj,.glb,.gltf,.step,.stp";

export default function UploadPage() {
  const user = useRequireUser();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string }>();

  if (!user) return <Loading />;

  function pick(f: File | undefined) {
    if (f) { setFile(f); setError(undefined); }
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) { setError({ message: "Choose a file to upload.", field: "file" }); return; }
    const f = new FormData(e.currentTarget);
    const body = new FormData();
    for (const k of ["title", "description", "category", "tags"]) body.append(k, String(f.get(k) ?? ""));
    body.append("file", file); // file must come after the text fields
    setBusy(true); setError(undefined);
    try {
      const r = await api<{ model: { slug: string } }>("/models", { method: "POST", body });
      router.push(`/models/${r.model.slug}`);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, field: err.field } : { message: "Upload failed. Try again." });
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Upload a model</h1>
      <p className="mt-2 text-fg-muted">Your model stays private until you choose to publish it. The original file is kept exactly as uploaded.</p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-5">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
          className={`rounded-panel border border-dashed px-6 py-10 text-center transition-colors ${drag ? "border-accent bg-accent/5" : error?.field === "file" ? "border-danger" : "border-line-strong"}`}
        >
          {file ? (
            <p className="text-sm"><span className="font-medium">{file.name}</span> <span className="text-fg-muted">({fileSize(file.size)})</span></p>
          ) : (
            <p className="text-sm text-fg-muted">Drag a file here, or choose one. STL, 3MF, OBJ, GLB, glTF, STEP. Up to 100 MB.</p>
          )}
          <Button variant="secondary" className="mt-4" onClick={() => input.current?.click()}>{file ? "Choose a different file" : "Choose a file"}</Button>
          <input ref={input} type="file" accept={ACCEPT} className="sr-only" aria-label="Model file" onChange={(e) => pick(e.target.files?.[0])} />
        </div>
        <Field label="Title" name="title" required maxLength={120} />
        <TextArea label="Description" name="description" maxLength={5000} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Category" name="category" defaultValue="">
            <option value="">No category</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Field label="Tags" name="tags" hint="Separate with commas, up to 10." />
        </div>
        <ErrorNote message={error?.message} />
        <Button type="submit" disabled={busy}>{busy ? "Uploading and checking…" : "Upload"}</Button>
      </form>
    </main>
  );
}
