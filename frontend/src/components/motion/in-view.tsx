"use client";

import { useEffect, useRef, useState } from "react";

/** Renders children only while on screen, so 3D scenes do not run (or hold a GPU context) off screen. */
export function InView({ children, className = "", margin = "150px" }: { children: React.ReactNode; className?: string; margin?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { rootMargin: margin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [margin]);
  return <div ref={ref} className={className}>{visible ? children : null}</div>;
}
