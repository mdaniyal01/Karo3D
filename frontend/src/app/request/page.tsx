"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useRequireUser } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ErrorNote, Loading, PageShell, TextArea } from "@/components/ui/misc";
import { ApiError, api } from "@/lib/api";
import { directUpload, extOfName } from "@/lib/direct-upload";
import { fileSize } from "@/lib/format";
import { useDirectUpload } from "@/lib/use-config";

const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,.stl,.3mf,.obj,.glb,.gltf,.step,.stp";

export default function RequestPage() {
  const user = useRequireUser();
  const direct = useDirectUpload();
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string }>();
  const [progress, setProgress] = useState("");

  if (!user) return <Loading />;
  const fe = (f: string) => (error?.field === f ? error.message : undefined);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true); setError(undefined);
    let id = "";
    try {
      const r = await api<{ request: { id: string } }>("/requests", {
        method: "POST",
        body: {
          title: text("title"), description: text("description"), intendedUse: text("intendedUse"), dimensionsNote: text("dimensionsNote"),
          materialNote: text("materialNote"), quantity: Number(text("quantity") || 1), deadline: text("deadline"),
          deliveryAddress: text("deliveryAddress"), phone: text("phone"),
        },
      });
      id = r.request.id;
      for (const [i, file] of files.entries()) {
        setProgress(`Uploading file ${i + 1} of ${files.length}…`);
        if (direct) {
          const uploadKey = await directUpload(file, "request", extOfName(file.name));
          await api(`/requests/${id}/files`, { method: "POST", body: { uploadKey, filename: file.name } });
        } else {
          const body = new FormData();
          body.append("file", file);
          await api(`/requests/${id}/files`, { method: "POST", body });
        }
      }
      router.push(`/requests/${id}`);
    } catch (err) {
      if (id) { router.push(`/requests/${id}?upload=failed`); return; }
      setError(err instanceof ApiError ? { message: err.message, field: err.field } : { message: "Something went wrong. Try again." });
      setBusy(false); setProgress("");
    }
  }

  return (
    <PageShell title="Request a creation" description="Tell us what you want made. You do not need any 3D modelling knowledge. We review it, contact you if we need more detail, design it, and send a preview and quotation for your approval.">
      <form onSubmit={submit} className="flex max-w-2xl flex-col gap-5">
        <Field label="What do you want made?" name="title" required maxLength={120} placeholder="For example: moon-shaped bedside lamp with a name" error={fe("title")} />
        <TextArea label="Describe it" name="description" required minLength={10} maxLength={5000} error={fe("description")} hint="Shape, size, style, how it will be used, anything that matters." />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Approximate dimensions" name="dimensionsNote" placeholder="e.g. 15 cm tall" />
          <Field label="Intended use" name="intendedUse" placeholder="e.g. gift, replacement part, prototype" />
          <Field label="Material and colour (if known)" name="materialNote" placeholder="e.g. black PLA" />
          <Field label="Quantity" name="quantity" type="number" min={1} max={10000} defaultValue={1} error={fe("quantity")} />
          <Field label="Needed by" name="deadline" type="date" error={fe("deadline")} />
          <Field label="Phone" name="phone" type="tel" autoComplete="tel" />
        </div>
        <TextArea label="Delivery address" name="deliveryAddress" className="min-h-20" />
        <div className="rounded-panel border border-dashed border-line-strong p-5">
          <p className="text-sm font-medium">Reference images, sketches or files</p>
          <p className="mt-1 text-sm text-fg-subtle">Up to 8 files, 25 MB each. Photos, PDF, STL, OBJ, GLB, 3MF, STEP. For a broken part, add photos from several angles and measurements.</p>
          {files.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {files.map((f, i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{f.name} <span className="text-fg-subtle">({fileSize(f.size)})</span></span><button type="button" className="text-fg-muted hover:text-danger" onClick={() => setFiles(files.filter((_, j) => j !== i))}>Remove</button></li>)}
            </ul>
          )}
          <Button variant="secondary" className="mt-3" disabled={files.length >= 8} onClick={() => picker.current?.click()}>Add files</Button>
          <input ref={picker} type="file" multiple accept={ACCEPT} className="sr-only" aria-label="Attach files" onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, 8)); e.target.value = ""; }} />
        </div>
        <ErrorNote message={error && !error.field ? error.message : undefined} />
        <Button type="submit" disabled={busy || direct === undefined}>{busy ? progress || "Submitting…" : "Submit request"}</Button>
      </form>
    </PageShell>
  );
}
