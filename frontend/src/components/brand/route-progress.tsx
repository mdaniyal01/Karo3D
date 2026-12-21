"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** A thin accent line across the top while a page change is loading. */
export function RouteProgress() {
  const pathname = usePathname();
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    el.style.transition = "transform 0.25s ease-out, opacity 0.4s 0.25s";
    el.style.transform = "scaleX(1)";
    el.style.opacity = "0";
    const t = window.setTimeout(() => { el.style.transition = "none"; el.style.transform = "scaleX(0)"; el.style.opacity = "1"; }, 750);
    return () => clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      const el = bar.current;
      if (!a || !el || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      el.style.transition = "none"; el.style.opacity = "1"; el.style.transform = "scaleX(0.06)";
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = "transform 7s cubic-bezier(0.1, 0.6, 0.2, 1)"; el.style.transform = "scaleX(0.85)"; }));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-[2px]"><div ref={bar} className="h-full origin-left bg-accent shadow-[0_0_10px_var(--accent-glow)]" style={{ transform: "scaleX(0)" }} /></div>;
}
