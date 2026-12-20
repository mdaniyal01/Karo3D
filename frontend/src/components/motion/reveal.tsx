"use client";

import { useEffect, useRef } from "react";

/**
 * Fades content up as it scrolls into view. Content is visible by default; only blocks that start below the
 * fold are hidden after load, so nothing is lost if scripts fail and there is no flash at the top of the page.
 */
export function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) { el.classList.add("fade-in-once"); return; }
    el.classList.add("reveal");
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) { el.classList.add("is-visible"); io.disconnect(); }
    }, { rootMargin: "0px 0px -8% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return <div ref={ref} className={className} style={{ ["--d" as string]: `${delay}ms` }}>{children}</div>;
}
