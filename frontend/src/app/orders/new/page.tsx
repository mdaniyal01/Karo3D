"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useRequireUser } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ErrorNote, Loading, PageShell, Select, TextArea } from "@/components/ui/misc";
import { ApiError, api } from "@/lib/api";
import { dims } from "@/lib/format";
import type { ModelCardData } from "@/lib/types";
import { useApi } from "@/lib/use-api";

type Mat = { id: string; name: string; colors: string[] };

function Inner() {
  const slug = useSearchParams().get("model");
  const user = useRequireUser();
  const router = useRouter();
  const model = useApi<{ model: ModelCardData; viewer: { isOwner: boolean } }>(user && slug ? `/models/${slug}` : null);
  const mats = useApi<{ materials: Mat[] }>("/materials");
  const [matId, setMatId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string }>();

  if (!slug) return <PageShell title="Print this model"><p className="text-fg-muted">Choose a model first from Explore or the Marketplace.</p></PageShell>;
  if (!user || (model.loading && !model.data) || (mats.loading && !mats.data)) return <Loading />;
  if (model.error || !model.data) return <PageShell title="Model not found"><p className="text-fg-muted">{model.error?.message}</p></PageShell>;
  const m = model.data.model;
  const materials = mats.data?.materials ?? [];
  const chosen = materials.find((x) => x.id === matId) ?? materials[0];
  const fe = (f: string) => (error?.field === f ? error.message : undefined);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true); setError(undefined);
    try {
      const r = await api<{ order: { id: string } }>("/orders", {
        method: "POST",
        body: {
          modelId: m.id, material: chosen ? chosen.name : text("material"), color: text("color"),
          quantity: Number(text("quantity") || 1), scalePercent: Number(text("scalePercent") || 100),
          notes: text("notes"), deliveryAddress: text("deliveryAddress"), phone: text("phone"),
        },
      });
      router.push(`/orders/${r.order.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? { message: err.message, field: err.field } : { message: "Something went wrong. Try again." });
      setBusy(false);
    }
  }

  return (
    <PageShell title="Print this model" description={`${m.title}, by @${m.ownerUsername}. Original size ${dims(m.dimensionsMm)}. We review the model, then send you a quotation. You pay nothing until you approve it.`}>
      <form onSubmit={submit} className="flex max-w-xl flex-col gap-5">
        {materials.length > 0 ? (
          <>
            <Select label="Material" name="material" value={chosen?.id} onChange={(e) => setMatId(e.target.value)}>
              {materials.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
            {chosen && chosen.colors.length > 0
              ? <Select label="Colour" name="color" key={chosen.id}>{chosen.colors.map((c) => <option key={c}>{c}</option>)}</Select>
              : <Field label="Colour" name="color" required />}
          </>
        ) : (
          <>
            <Field label="Material" name="material" required placeholder="e.g. PLA" />
            <Field label="Colour" name="color" required />
          </>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Quantity" name="quantity" type="number" min={1} max={1000} defaultValue={1} />
          <Field label="Scale (%)" name="scalePercent" type="number" min={10} max={1000} defaultValue={100} hint="100 is the original size." />
        </div>
        <TextArea label="Notes" name="notes" maxLength={1000} />
        <TextArea label="Delivery address" name="deliveryAddress" required className="min-h-20" error={fe("deliveryAddress")} />
        <Field label="Phone" name="phone" type="tel" required autoComplete="tel" error={fe("phone")} />
        <ErrorNote message={error && !["deliveryAddress", "phone"].includes(error.field ?? "") ? error.message : undefined} />
        <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Request quotation"}</Button>
      </form>
    </PageShell>
  );
}

export default function NewOrderPage() {
  return <Suspense fallback={<Loading />}><Inner /></Suspense>;
}
