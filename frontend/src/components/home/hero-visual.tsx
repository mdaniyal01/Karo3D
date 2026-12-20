"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { InView } from "@/components/motion/in-view";

const HeroScene = dynamic(() => import("./hero-scene"), { ssr: false });
const LAYERS = 300;

/** The 3D print animation with a small live read-out. Nothing here is customer data: it is an illustration. */
export function HeroVisual() {
  const layer = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [still] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function onProgress(p: number) {
    if (layer.current) layer.current.textContent = String(Math.round(p * LAYERS)).padStart(3, "0");
    if (bar.current) bar.current.style.transform = `scaleX(${p})`;
  }

  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-panel border border-line bg-[radial-gradient(ellipse_at_50%_30%,#171c20_0%,#0c0d0e_70%)] sm:aspect-[5/4] lg:aspect-auto lg:h-[560px]">
      <InView className="absolute inset-0 cursor-grab active:cursor-grabbing"><HeroScene onProgress={onProgress} still={still} /></InView>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-bg/90 to-transparent p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-2 font-mono text-[11px] tracking-wide text-fg-muted">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-accent" />
            <span>LAYER <span ref={layer} className="text-fg">000</span> / {LAYERS}</span>
            <span className="text-fg-subtle">· 0.2 MM · PLA</span>
          </div>
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-line"><div ref={bar} className="h-full origin-left bg-accent" style={{ transform: "scaleX(0)" }} /></div>
        </div>
        <p className="hidden text-right text-[11px] text-fg-subtle sm:block">Illustration. Drag to rotate.</p>
      </div>
    </div>
  );
}
