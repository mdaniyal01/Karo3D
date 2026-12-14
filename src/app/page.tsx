import Image from "next/image";
import { LinkButton } from "@/components/ui/button";

const paths = [
  { title: "Create in the browser", body: "Model with basic shapes, text and boolean operations. No software to install.", href: "/create", cta: "Open the studio" },
  { title: "Upload a file", body: "Bring STL, 3MF, OBJ, GLB, GLTF or STEP files from Blender, Fusion, SolidWorks or FreeCAD.", href: "/create", cta: "Upload a model" },
  { title: "Request a creation", body: "Describe the idea, add photos and measurements. We design it, you approve it, we print it.", href: "/request", cta: "Start a request" },
];

export default function Home() {
  return (
    <main>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:py-24">
          <div>
            <h1 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
              Turn an idea into a physical object.
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-fg-muted">
              Design it here, upload a model you already have, or tell us what you need.
              Karo3D prints it and delivers it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/request">Request a creation</LinkButton>
              <LinkButton href="/explore" variant="secondary">Explore models</LinkButton>
            </div>
          </div>
          <div className="relative aspect-[3/2] overflow-hidden rounded-panel border border-line">
            <Image src="/brand/karo3d-hero.jpg" alt="Karo3D logo in 3D" fill sizes="(min-width:1024px) 600px, 100vw" className="object-cover" priority />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6">
        <h2 className="text-2xl font-semibold tracking-tight">Three ways to start</h2>
        <div className="mt-8 grid gap-px overflow-hidden rounded-panel border border-line bg-line md:grid-cols-3">
          {paths.map((p) => (
            <div key={p.title} className="flex flex-col bg-surface-1 p-6">
              <h3 className="text-lg font-medium">{p.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-muted">{p.body}</p>
              <div className="mt-6">
                <LinkButton href={p.href} variant="secondary">{p.cta}</LinkButton>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
