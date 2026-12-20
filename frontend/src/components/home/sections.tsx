"use client";

import Link from "next/link";
import { ModelCard } from "@/components/models/model-card";
import { LinkButton } from "@/components/ui/button";
import { Reveal } from "@/components/motion/reveal";
import { TiltCard } from "@/components/motion/tilt-card";
import type { ModelCardData } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { BooleanDemo } from "./boolean-demo";
import { IconBox, IconBrand, IconBuilding, IconChat, IconCheck, IconCube, IconFigure, IconGift, IconIdea, IconPrinter, IconRocket, IconUpload, IconWrench } from "./icons";

const steps = [
  { icon: <IconIdea />, title: "Start with an idea", body: "Describe it, upload a file you already have, or build it in the browser." },
  { icon: <IconCube />, title: "We check it", body: "Size and mesh checks run automatically. Our team reviews anything unusual." },
  { icon: <IconCheck />, title: "Approve a quotation", body: "You see the price before anything is made, and pay only after you approve it." },
  { icon: <IconPrinter />, title: "We print it", body: "Your job joins the print queue. Every part gets a quality check." },
  { icon: <IconBox />, title: "It is delivered", body: "You follow each step in your studio, with a notification at every change." },
];

export function HowItWorks() {
  return (
    <section className="mx-auto max-w-[1280px] px-4 py-20 sm:px-6">
      <Reveal><h2 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">From idea to object, in five steps</h2></Reveal>
      <ol className="relative mt-12 grid gap-8 md:grid-cols-5 md:gap-4">
        <svg className="pointer-events-none absolute left-0 right-0 top-6 hidden h-px w-full md:block" preserveAspectRatio="none" viewBox="0 0 100 1" aria-hidden>
          <line x1="6" x2="94" y1="0.5" y2="0.5" stroke="var(--accent)" strokeOpacity="0.5" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="4 5" />
        </svg>
        {steps.map((s, i) => (
          <li key={s.title}>
            <Reveal delay={i * 110}>
              <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-line-strong bg-bg text-accent shadow-[0_0_0_6px_var(--bg)]">{s.icon}</div>
              <p className="mt-5 font-mono text-xs text-fg-subtle">0{i + 1}</p>
              <h3 className="mt-1 font-medium">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">{s.body}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}

const paths = [
  { icon: <IconCube />, title: "Create in the browser", body: "Shapes, move, rotate and scale in millimetres, join and cut, then save and export.", href: "/create/studio", cta: "Open the studio" },
  { icon: <IconUpload />, title: "Upload a file", body: "STL, OBJ, GLB, glTF, 3MF and STEP from Blender, Fusion, SolidWorks or FreeCAD.", href: "/create/upload", cta: "Upload a model" },
  { icon: <IconChat />, title: "Request a creation", body: "No modelling needed. Describe it and add photos. We design it and you approve a preview.", href: "/request", cta: "Start a request" },
];

export function Paths() {
  return (
    <section className="border-y border-line bg-surface-1/40">
      <div className="mx-auto max-w-[1280px] px-4 py-20 sm:px-6">
        <Reveal><h2 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">Three ways to start</h2></Reveal>
        <div className="mt-10 grid gap-5 md:grid-cols-3" style={{ perspective: "1200px" }}>
          {paths.map((p, i) => (
            <Reveal key={p.title} delay={i * 100}>
              <TiltCard className="h-full rounded-panel border border-line bg-surface-1 p-6 transition-colors hover:border-accent/40">
                <div className="flex h-11 w-11 items-center justify-center rounded-control border border-line-strong bg-bg text-accent">{p.icon}</div>
                <h3 className="mt-5 text-lg font-medium">{p.title}</h3>
                <p className="mt-2 min-h-16 text-sm leading-relaxed text-fg-muted">{p.body}</p>
                <div className="mt-5"><LinkButton href={p.href} variant="secondary">{p.cta}</LinkButton></div>
              </TiltCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function StudioTeaser() {
  return (
    <section className="mx-auto grid max-w-[1280px] items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
      <Reveal>
        <p className="font-mono text-xs text-accent">3D STUDIO</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Model right in your browser</h2>
        <p className="mt-4 max-w-md leading-relaxed text-fg-muted">Nothing to install. Combine simple shapes into a real, printable solid. This is the same cutting and joining the studio uses, running live. Try it.</p>
        <ul className="mt-6 space-y-2 text-sm text-fg-muted">
          {["Sizes in millimetres, on a real print bed grid", "Join, cut out and overlap shapes", "Undo and redo, save your project, export STL"].map((t) => (
            <li key={t} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" />{t}</li>
          ))}
        </ul>
        <div className="mt-8"><LinkButton href="/create/studio">Open the studio</LinkButton></div>
      </Reveal>
      <Reveal delay={120}><BooleanDemo /></Reveal>
    </section>
  );
}

const uses = [
  { icon: <IconWrench />, title: "Replacement parts", body: "Broken clip, knob or bracket? Send photos and measurements." },
  { icon: <IconGift />, title: "Gifts and nameplates", body: "Personalised keepsakes, signs and decorative objects." },
  { icon: <IconBuilding />, title: "Architecture models", body: "Miniature buildings for students, architects and firms." },
  { icon: <IconRocket />, title: "Prototypes", body: "Test a product idea in your hands before you commit." },
  { icon: <IconFigure />, title: "Collectibles", body: "Miniatures, figures and board game pieces." },
  { icon: <IconBrand />, title: "Business branding", body: "Displays, signage, logos and branded items." },
];

export function UseCases() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-[1280px] px-4 py-20 sm:px-6">
        <Reveal><h2 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">What people make with us</h2></Reveal>
        <Reveal className="mt-10">
          <div className="grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {uses.map((u) => (
              <Link key={u.title} href="/request" className="group relative flex h-full flex-col bg-surface-1 p-6 transition-colors hover:bg-surface-2">
                <span className="text-fg-subtle transition-colors group-hover:text-accent">{u.icon}</span>
                <h3 className="mt-4 font-medium">{u.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{u.body}</p>
                <span className="mt-4 text-sm text-fg-subtle transition-all group-hover:translate-x-1 group-hover:text-accent">Request one →</span>
              </Link>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/** Real models from the community. If there are none yet, it says so and invites the first one. */
export function CommunityFeed() {
  const { data, loading } = useApi<{ models: ModelCardData[] }>("/explore?sort=new");
  const models = (data?.models ?? []).slice(0, 4);
  return (
    <section className="border-t border-line bg-surface-1/40">
      <div className="mx-auto max-w-[1280px] px-4 py-20 sm:px-6">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">Fresh from the community</h2>
            <LinkButton href="/explore" variant="secondary">Explore all models</LinkButton>
          </div>
        </Reveal>
        <div className="mt-10">
          {loading && !data ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-panel border border-line bg-surface-1" />)}</div>
            : models.length === 0 ? (
              <Reveal>
                <div className="rounded-panel border border-dashed border-line-strong px-6 py-14 text-center">
                  <p className="font-medium">No models have been published yet</p>
                  <p className="mx-auto mt-2 max-w-md text-sm text-fg-muted">Be the first to share a creation. Upload a file or build one in the studio, then make it public.</p>
                  <div className="mt-6 flex justify-center gap-3"><LinkButton href="/create/upload">Upload a model</LinkButton><LinkButton href="/create/studio" variant="secondary">Open the studio</LinkButton></div>
                </div>
              </Reveal>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {models.map((m, i) => <Reveal key={m.id} delay={i * 90}><ModelCard m={m} /></Reveal>)}
              </div>
            )}
        </div>
      </div>
    </section>
  );
}

export function ClosingCta() {
  return (
    <section className="relative overflow-hidden border-t border-line">
      <div className="blueprint pointer-events-none absolute inset-0 opacity-70" />
      <div className="relative mx-auto max-w-[1280px] px-4 py-24 text-center sm:px-6">
        <Reveal>
          <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight sm:text-5xl"><span className="chrome-text">Have something in mind?</span></h2>
          <p className="mx-auto mt-4 max-w-lg text-fg-muted">Tell us what you need. We will tell you how we would make it, and what it costs, before you commit.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3"><LinkButton href="/request">Request a creation</LinkButton><LinkButton href="/explore" variant="secondary">Browse models</LinkButton></div>
        </Reveal>
      </div>
    </section>
  );
}
