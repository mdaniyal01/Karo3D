"use client";

import { useEffect } from "react";

const MIN_MS = 1500;

/** Drives the real progress of the intro: it only finishes after the page and fonts have loaded. */
export function SplashController() {
  useEffect(() => {
    const root = document.documentElement;
    if (root.classList.contains("no-splash") || root.classList.contains("splash-done")) return;
    const bar = document.getElementById("splash-bar");
    const pct = document.getElementById("splash-pct");
    const start = performance.now();
    let fontsReady = false, p = 0, raf = 0, timer = 0;
    void document.fonts?.ready.then(() => { fontsReady = true; });
    if (!document.fonts) fontsReady = true;

    const tick = (now: number) => {
      const elapsed = now - start;
      const loaded = document.readyState === "complete" && fontsReady && elapsed > MIN_MS;
      p = loaded ? p + (1 - p) * 0.22 : Math.min(0.9, (elapsed / MIN_MS) * 0.9);
      if (bar) bar.style.transform = `scaleX(${p})`;
      if (pct) pct.textContent = String(Math.round(p * 100));
      if (loaded && p > 0.995) {
        root.classList.add("splash-done");
        try { sessionStorage.setItem("k3d-splash", "1"); } catch { /* private mode */ }
        timer = window.setTimeout(() => root.classList.add("splash-gone"), 900);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  }, []);
  return null;
}
