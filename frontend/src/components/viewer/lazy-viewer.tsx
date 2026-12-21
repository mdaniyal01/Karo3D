"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const ModelViewer = dynamic(() => import("./model-viewer"), {
  ssr: false,
  loading: () => <div className="flex h-full w-full items-center justify-center bg-surface-1 text-sm text-fg-subtle">Loading 3D preview…</div>,
});

type Props = { src: string; interactive?: boolean; autoRotate?: boolean; className?: string; whenVisible?: boolean; toolbar?: boolean };

/** Loads three.js only when needed. With whenVisible the 3D scene exists only while it is on screen. */
export function LazyViewer({ whenVisible = false, ...props }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(!whenVisible);

  useEffect(() => {
    if (!whenVisible || !ref.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { rootMargin: "120px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [whenVisible]);

  return <div ref={ref} className="h-full w-full">{visible ? <ModelViewer {...props} /> : null}</div>;
}
