const b = { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export const Ico = {
  move: <svg {...b}><path d="M8 1.5v13M1.5 8h13M8 1.5 6 3.5M8 1.5l2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2" /></svg>,
  rotate: <svg {...b}><path d="M13 8a5 5 0 1 1-1.5-3.5" /><path d="M13 2.5v3h-3" /></svg>,
  scale: <svg {...b}><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9" /></svg>,
  undo: <svg {...b}><path d="M3 6h6a4 4 0 0 1 0 8H6" /><path d="M5.5 3.5 3 6l2.5 2.5" /></svg>,
  redo: <svg {...b}><path d="M13 6H7a4 4 0 0 0 0 8h3" /><path d="m10.5 3.5 2.5 2.5-2.5 2.5" /></svg>,
  copy: <svg {...b}><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" /><path d="M10.5 3.5v-.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h.5" /></svg>,
  trash: <svg {...b}><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v4M9.2 7v4" /></svg>,
  download: <svg {...b}><path d="M8 2v8M4.8 7 8 10.2 11.2 7M2.5 13.5h11" /></svg>,
};
