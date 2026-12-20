"use client";

import { useRef } from "react";

/** Gentle 3D tilt and a light that follows the pointer. Mouse only; does nothing on touch screens. */
export function TiltCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    ref.current.style.transform = `perspective(900px) rotateX(${(0.5 - py) * 6}deg) rotateY(${(px - 0.5) * 8}deg)`;
    ref.current.style.setProperty("--mx", `${px * 100}%`);
    ref.current.style.setProperty("--my", `${py * 100}%`);
  }
  function leave() { if (ref.current) ref.current.style.transform = ""; }

  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave}
      className={`spot relative transition-transform duration-200 ease-out will-change-transform ${className}`}>
      {children}
    </div>
  );
}
