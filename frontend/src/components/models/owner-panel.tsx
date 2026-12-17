"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ErrorNote, Select, TextArea } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";
import { CATEGORIES, type ModelDetail } from "@/lib/types";

export function OwnerPanel({ model, onSaved }: { model: ModelDetail; onSaved: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setMsg(undefined);
    try {
      await api(`/models/${model.id}`, {
        method: "PATCH",
        body: {
          title: String(f.get("title")), description: String(f.get("description")), category: String(f.get("category")),
          tags: String(f.get("tags")).split(","), visibility: f.get("visibility"), allowDownload: f.get("allowDownload"),
          allowPrinting: f.get("allowPrinting"), licence: String(f.get("licence")), allowRemix: f.get("allowRemix") === "true",
        },
      });
      setMsg({ ok: true, text: "Saved." });
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    }
    setBusy(false);
  }

  async function remove() {
    if (!window.confirm("Delete this model and its files permanently? Orders already placed keep their record.")) return;
    try {
      await api(`/models/${model.id}`, { method: "DELETE" });
      router.push("/studio");
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    }
  }

  return (
    <section className="rounded-panel border border-line bg-surface-1 p-5">
      <h2 className="font-medium">Your settings</h2>
      <form onSubmit={save} className="mt-4 flex flex-col gap-4" key={model.id + model.visibility + model.title}>
        <Field label="Title" name="title" defaultValue={model.title} required maxLength={120} />
        <TextArea label="Description" name="description" defaultValue={model.description ?? ""} />
        <Select label="Category" name="category" defaultValue={model.category ?? ""}>
          <option value="">No category</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Field label="Tags" name="tags" defaultValue={model.tags.join(", ")} hint="Comma separated." />
        <Select label="Visibility" name="visibility" defaultValue={model.visibility}>
          <option value="private">Private: only you</option>
          <option value="unlisted">Unlisted: anyone with the link</option>
          <option value="public">Public: appears in Explore</option>
        </Select>
        <Select label="Who can download the original file" name="allowDownload" defaultValue={model.allowDownload}>
          <option value="none">Nobody (only you)</option>
          <option value="free">Anyone, free</option>
        </Select>
        <Select label="Who can order a physical print" name="allowPrinting" defaultValue={model.allowPrinting}>
          <option value="none">Nobody</option>
          <option value="owner_only">Only you</option>
          <option value="anyone">Anyone (appears in Marketplace if public)</option>
        </Select>
        <Select label="Remixing" name="allowRemix" defaultValue={String(model.allowRemix)}>
          <option value="false">Not allowed</option>
          <option value="true">Others may remix (they get a copy of your original file, with credit to you)</option>
        </Select>
        <Field label="Licence" name="licence" defaultValue={model.licence ?? ""} hint="For example: personal use only, CC BY 4.0, all rights reserved." />
        {msg && (msg.ok ? <p role="status" className="text-sm text-accent">{msg.text}</p> : <ErrorNote message={msg.text} />)}
        <div className="flex gap-3">
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button>
          <Button variant="ghost" onClick={remove} className="text-danger hover:text-danger">Delete model</Button>
        </div>
      </form>
    </section>
  );
}
