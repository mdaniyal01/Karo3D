import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/button";

export const metadata: Metadata = { title: "Create" };

export default function CreatePage() {
  return (
    <main className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Create</h1>
      <p className="mt-2 max-w-xl text-fg-muted">Start from a file you already have, or ask our team to design it for you.</p>
      <div className="mt-10 grid gap-px overflow-hidden rounded-panel border border-line bg-line md:grid-cols-3">
        <div className="flex flex-col bg-surface-1 p-6">
          <h2 className="text-lg font-medium">Upload a model</h2>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-muted">STL, OBJ, GLB and glTF files get a 3D preview, size and watertight check. 3MF and STEP are stored safely and reviewed by our team (preview for these formats is not built yet).</p>
          <div className="mt-6"><LinkButton href="/create/upload">Upload a file</LinkButton></div>
        </div>
        <div className="flex flex-col bg-surface-1 p-6">
          <h2 className="text-lg font-medium">3D studio</h2>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-muted">Build with basic shapes, move, rotate and scale in millimetres, combine with boolean operations, then save and export.</p>
          <div className="mt-6"><LinkButton href="/create/studio" variant="secondary">Open the studio</LinkButton></div>
        </div>
        <div className="flex flex-col bg-surface-1 p-6">
          <h2 className="text-lg font-medium">Request a creation</h2>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-muted">No modelling needed. Describe the idea, we design, you approve a preview and quotation, we print.</p>
          <div className="mt-6"><LinkButton href="/request" variant="secondary">Start a request</LinkButton></div>
        </div>
      </div>
    </main>
  );
}
