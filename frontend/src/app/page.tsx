import { HeroVisual } from "@/components/home/hero-visual";
import { ClosingCta, CommunityFeed, HowItWorks, Paths, StudioTeaser, UseCases } from "@/components/home/sections";
import { LinkButton } from "@/components/ui/button";

const formats = ["STL", "3MF", "OBJ", "GLB", "glTF", "STEP"];

export default function Home() {
  return (
    <main>
      <section className="relative overflow-hidden">
        <div className="blueprint pointer-events-none absolute inset-0" />
        <div className="relative mx-auto grid max-w-[1280px] items-center gap-10 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:pb-24 lg:pt-16">
          <div>
            <p className="fade-in-once mb-5 inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface-1/70 px-3 py-1 text-xs text-fg-muted">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-accent" /> 3D design and custom printing, in one place
            </p>
            <h1 className="fade-in-once max-w-xl text-4xl font-semibold leading-[1.06] tracking-tight sm:text-6xl" style={{ ["--d" as string]: "80ms" }}>
              <span className="chrome-text">Turn an idea into a</span> <span className="accent-text">physical object.</span>
            </h1>
            <p className="fade-in-once mt-6 max-w-lg text-lg leading-relaxed text-fg-muted" style={{ ["--d" as string]: "160ms" }}>
              Design it here, upload a model you already have, or tell us what you need. Karo3D prints it and delivers it.
            </p>
            <div className="fade-in-once mt-8 flex flex-wrap gap-3" style={{ ["--d" as string]: "240ms" }}>
              <LinkButton href="/request" className="h-11 px-5">Request a creation</LinkButton>
              <LinkButton href="/create/studio" variant="secondary" className="h-11 px-5">Open the 3D studio</LinkButton>
            </div>
            <div className="fade-in-once mt-10" style={{ ["--d" as string]: "320ms" }}>
              <p className="text-xs text-fg-subtle">Bring files from Blender, Fusion, SolidWorks, FreeCAD and more</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {formats.map((f) => <li key={f} className="rounded-control border border-line-strong px-2 py-1 font-mono text-[11px] text-fg-muted">{f}</li>)}
              </ul>
            </div>
          </div>
          <div className="fade-in-once" style={{ ["--d" as string]: "200ms" }}><HeroVisual /></div>
        </div>
      </section>
      <HowItWorks />
      <Paths />
      <StudioTeaser />
      <UseCases />
      <CommunityFeed />
      <ClosingCta />
    </main>
  );
}
