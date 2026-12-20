import Image from "next/image";
import Link from "next/link";
import { mainNav } from "@/config/nav";

const more = [["Upload a model", "/create/upload"], ["3D studio", "/create/studio"], ["Sign in", "/login"], ["Create account", "/signup"]] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-4 py-14 text-sm sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Image src="/brand/karo3d-logo.png" alt="Karo3D" width={1200} height={400} className="h-9 w-auto mix-blend-lighten" />
          <p className="mt-4 max-w-xs leading-relaxed text-fg-muted">Design it, share it, order it. A place to make physical objects from ideas.</p>
        </div>
        <nav aria-label="Explore the site"><p className="mb-3 text-fg-subtle">Site</p>
          <ul className="space-y-2">{mainNav.map((i) => <li key={i.href}><Link href={i.href} className="text-fg-muted transition-colors hover:text-fg">{i.label}</Link></li>)}</ul></nav>
        <nav aria-label="Get started"><p className="mb-3 text-fg-subtle">Get started</p>
          <ul className="space-y-2">{more.map(([l, h]) => <li key={h}><Link href={h} className="text-fg-muted transition-colors hover:text-fg">{l}</Link></li>)}</ul></nav>
      </div>
      <div className="border-t border-line"><p className="mx-auto max-w-[1280px] px-4 py-5 text-xs text-fg-subtle sm:px-6">Karo3D. Models you publish stay yours.</p></div>
    </footer>
  );
}
