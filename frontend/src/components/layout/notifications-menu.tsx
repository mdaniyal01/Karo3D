"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";

type Note = { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

export function NotificationsMenu() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = () => api<{ notifications: Note[]; unread: number }>("/notifications")
      .then((r) => { if (alive) { setNotes(r.notifications); setUnread(r.unread); } }).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  useEffect(() => {
    const close = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  async function markAll() {
    await api("/notifications/read-all", { method: "POST" }).catch(() => {});
    setUnread(0);
    setNotes((n) => n.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
  }

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className="relative flex h-9 w-9 items-center justify-center rounded-control text-fg-muted hover:bg-surface-2 hover:text-fg">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 13h10l-1.2-1.6V8a3.8 3.8 0 0 0-7.6 0v3.4L4 13Z" /><path d="M7.5 15a1.5 1.5 0 0 0 3 0" /></svg>
        {unread > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-accent" />}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-panel border border-line-strong bg-surface-1 shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-sm font-medium">Notifications</span>
            {unread > 0 && <button type="button" onClick={markAll} className="text-xs text-fg-muted hover:text-fg">Mark all read</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {notes.length === 0 && <li className="px-4 py-8 text-center text-sm text-fg-muted">No notifications yet.</li>}
            {notes.map((n) => {
              const inner = (
                <>
                  <p className={`text-sm ${n.readAt ? "text-fg-muted" : "text-fg"}`}>{n.title}</p>
                  {n.body && <p className="mt-0.5 text-xs text-fg-subtle">{n.body}</p>}
                  <p className="mt-1 text-xs text-fg-subtle">{dateTime(n.createdAt)}</p>
                </>
              );
              return (
                <li key={n.id} className="border-b border-line last:border-0">
                  {n.link ? <Link href={n.link} onClick={() => setOpen(false)} className="block px-4 py-3 hover:bg-surface-2">{inner}</Link> : <div className="px-4 py-3">{inner}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
