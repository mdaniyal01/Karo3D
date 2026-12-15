import { dateTime } from "@/lib/format";

type Ev = { id: string; toStatus: string; note: string | null; createdAt: string; actor: string | null };

export function StatusTimeline({ events, labels }: { events: Ev[]; labels: Record<string, string> }) {
  return (
    <ol className="space-y-4 border-l border-line pl-5">
      {events.map((e) => (
        <li key={e.id} className="relative">
          <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-accent" />
          <p className="text-sm font-medium">{labels[e.toStatus] ?? e.toStatus}</p>
          {e.note && <p className="text-sm text-fg-muted">{e.note}</p>}
          <p className="text-xs text-fg-subtle">{dateTime(e.createdAt)}{e.actor ? ` · @${e.actor}` : ""}</p>
        </li>
      ))}
    </ol>
  );
}
