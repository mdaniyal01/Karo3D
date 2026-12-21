import Link from "next/link";
import { LazyViewer } from "@/components/viewer/lazy-viewer";
import { Badge } from "@/components/ui/misc";
import { dims } from "@/lib/format";
import type { ModelCardData } from "@/lib/types";

export function ModelCard({ m, showStatus = false }: { m: ModelCardData; showStatus?: boolean }) {
  return (
    <article className="group overflow-hidden rounded-panel border border-line bg-surface-1 transition-[border-color,transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-[0_12px_40px_-18px_var(--accent-glow)]">
      <Link href={`/models/${m.slug}`} className="block">
        <div className="aspect-[4/3] border-b border-line bg-surface-1">
          {m.hasPreview ? (
            <LazyViewer src={`/models/${m.id}/preview`} whenVisible autoRotate interactive={false} />
          ) : (
            <div className="flex h-full items-center justify-center px-4 text-center text-sm text-fg-subtle">3D preview not available for this file format yet</div>
          )}
        </div>
        <div className="p-4">
          <h3 className="truncate font-medium">{m.title}</h3>
          <p className="mt-0.5 truncate text-sm text-fg-muted">by @{m.ownerUsername}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
            <span>{dims(m.dimensionsMm)}</span>
            <span>· {m.likes} {m.likes === 1 ? "like" : "likes"}</span>
            <span>· {m.comments} {m.comments === 1 ? "comment" : "comments"}</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {showStatus && <Badge tone={m.visibility === "public" ? "accent" : "neutral"}>{m.visibility === "public" ? "Public" : m.visibility === "unlisted" ? "Unlisted" : "Private"}</Badge>}
            {m.hiddenByAdmin && <Badge tone="danger">Hidden by moderators</Badge>}
            {m.allowPrinting === "anyone" && <Badge>Can be printed</Badge>}
            {m.featured && <Badge tone="accent">Featured</Badge>}
          </div>
        </div>
      </Link>
    </article>
  );
}
