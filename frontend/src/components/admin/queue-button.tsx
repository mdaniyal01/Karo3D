"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, errorMessage } from "@/lib/api";

/** Adds an order or request to the print queue. */
export function QueueButton({ target }: { target: { orderId: string } | { requestId: string } }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string>();
  async function add() {
    setState("busy"); setError(undefined);
    try { await api("/admin/jobs", { method: "POST", body: target }); setState("done"); }
    catch (e) { setError(errorMessage(e)); setState("idle"); }
  }
  return (
    <div className="space-y-2">
      {state === "done"
        ? <p role="status" className="text-sm text-accent">Added to the print queue. <Link href="/admin/manufacturing" className="underline underline-offset-4">Open manufacturing</Link></p>
        : <Button variant="secondary" disabled={state === "busy"} onClick={add}>Add to print queue</Button>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
