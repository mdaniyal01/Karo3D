import Image from "next/image";

/**
 * Intro screen. It is plain HTML so it paints with the first frame; SplashController finishes it once the page
 * has really loaded. A small script in the document head skips it for repeat visits in the same session.
 */
export function Splash() {
  return (
    <div id="splash" className="splash" aria-hidden="true">
      <div className="blueprint absolute inset-0 opacity-50" />
      <div className="splash-glow" />
      <svg className="splash-ring" viewBox="0 0 400 400" fill="none" stroke="currentColor" strokeWidth="0.6" style={{ color: "var(--line-strong)" }}>
        <circle cx="200" cy="200" r="196" strokeDasharray="2 7" />
        <circle cx="200" cy="200" r="150" strokeDasharray="30 10" strokeOpacity="0.6" />
        <circle cx="200" cy="200" r="104" strokeDasharray="1 5" />
        <path d="M200 0v18M200 382v18M0 200h18M382 200h18" strokeWidth="1" style={{ color: "var(--accent)" }} />
      </svg>
      <span className="splash-corner left-6 top-6 border-l border-t" />
      <span className="splash-corner right-6 top-6 border-r border-t" />
      <span className="splash-corner bottom-6 left-6 border-b border-l" />
      <span className="splash-corner bottom-6 right-6 border-b border-r" />
      <div className="splash-center">
        <svg className="splash-hex" viewBox="0 0 100 100"><path pathLength={1} d="M50 6 88 28v44L50 94 12 72V28Z" /></svg>
        <Image src="/brand/karo3d-logo.png" alt="" width={1200} height={400} priority className="splash-logo mix-blend-lighten" />
        <div className="splash-bar"><i id="splash-bar" suppressHydrationWarning /></div>
        <p className="splash-meta"><span id="splash-pct" suppressHydrationWarning>0</span>%&nbsp;&nbsp;LOADING YOUR STUDIO</p>
      </div>
    </div>
  );
}
