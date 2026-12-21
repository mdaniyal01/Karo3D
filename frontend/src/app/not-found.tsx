import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="relative mx-auto flex min-h-[70vh] max-w-[1280px] flex-col items-center justify-center overflow-hidden px-4 py-20 text-center sm:px-6">
      <div className="blueprint pointer-events-none absolute inset-0 opacity-60" />
      <svg className="float-slow relative" width="150" height="150" viewBox="0 0 120 120" fill="none" aria-hidden>
        <path d="M60 14 98 36v44L60 102 22 80V36Z" stroke="var(--line-strong)" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M22 36 60 58l38-22M60 58v44" stroke="var(--line-strong)" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M60 14 98 36 60 58 22 36Z" fill="var(--surface-2)" stroke="var(--accent)" strokeWidth="1.5" strokeLinejoin="round" strokeDasharray="4 4" />
        <circle cx="60" cy="58" r="3" fill="var(--accent)" />
      </svg>
      <p className="relative mt-6 font-mono text-sm text-accent">ERROR 404</p>
      <h1 className="relative mt-2 text-4xl font-semibold tracking-tight sm:text-5xl"><span className="chrome-text">This part is missing</span></h1>
      <p className="relative mt-4 max-w-md text-fg-muted">The page you are looking for does not exist, or it moved. Check the address, or go back to somewhere that does.</p>
      <div className="relative mt-8 flex gap-3"><LinkButton href="/">Back to home</LinkButton><LinkButton href="/explore" variant="secondary">Explore models</LinkButton></div>
    </main>
  );
}
