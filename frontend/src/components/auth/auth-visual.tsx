"use client";

import dynamic from "next/dynamic";
import { InView } from "@/components/motion/in-view";

const BooleanScene = dynamic(() => import("@/components/home/boolean-scene"), { ssr: false });

/** Left side of the sign in and sign up pages: a live 3D cut and a few honest reasons to join. */
export function AuthVisual({ signup }: { signup: boolean }) {
  const points = signup
    ? ["Model in the browser or upload a file you already have", "Publish when you are ready, keep the rest private", "Order a print and follow it all the way to your door"]
    : ["Your designs, uploads and orders are waiting", "Track quotations and payments in one place", "Pick up where you left off in the studio"];
  return (
    <aside className="relative hidden overflow-hidden border-r border-line bg-[radial-gradient(ellipse_at_50%_30%,#151a1d_0%,#0c0d0e_75%)] lg:block">
      <div className="blueprint pointer-events-none absolute inset-0 opacity-60" />
      <InView className="absolute inset-0 cursor-grab active:cursor-grabbing"><BooleanScene op="subtract" distance={1.7} lift={24} /></InView>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/80 to-transparent p-10 pt-24">
        <h2 className="max-w-sm text-2xl font-semibold tracking-tight"><span className="chrome-text">{signup ? "Your workshop, online." : "Welcome back."}</span></h2>
        <ul className="mt-5 space-y-2.5 text-sm text-fg-muted">
          {points.map((p) => <li key={p} className="flex gap-2.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{p}</li>)}
        </ul>
      </div>
    </aside>
  );
}
