"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { InView } from "@/components/motion/in-view";
import type { CsgOp } from "@/components/editor/geometry";

const BooleanScene = dynamic(() => import("./boolean-scene"), { ssr: false });
const OPS: { op: CsgOp; label: string; hint: string }[] = [
  { op: "union", label: "Join", hint: "Merge two shapes into one solid." },
  { op: "subtract", label: "Cut out", hint: "Remove one shape from the other, like a socket or a hole." },
  { op: "intersect", label: "Overlap only", hint: "Keep just the part both shapes share." },
];

/** The same boolean operations the 3D studio uses, running live. */
export function BooleanDemo() {
  const [op, setOp] = useState<CsgOp>("subtract");
  return (
    <div className="overflow-hidden rounded-panel border border-line bg-surface-1">
      <div className="aspect-[4/3] bg-[radial-gradient(ellipse_at_50%_35%,#171c20_0%,#101214_75%)]">
        <InView className="h-full w-full cursor-grab active:cursor-grabbing"><BooleanScene op={op} /></InView>
      </div>
      <div className="border-t border-line p-4">
        <div role="tablist" aria-label="Operation" className="flex gap-2">
          {OPS.map((o) => (
            <button key={o.op} role="tab" aria-selected={op === o.op} onClick={() => setOp(o.op)}
              className={`h-9 flex-1 rounded-control border text-sm transition-colors ${op === o.op ? "border-accent bg-accent/10 text-accent" : "border-line-strong text-fg-muted hover:text-fg"}`}>
              {o.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-fg-muted">{OPS.find((o) => o.op === op)?.hint} Drag to look around.</p>
      </div>
    </div>
  );
}
