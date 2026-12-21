import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { RouteProgress } from "@/components/brand/route-progress";
import { Splash } from "@/components/brand/splash";
import { SplashController } from "@/components/brand/splash-controller";
import { AuthProvider } from "@/components/auth/auth-provider";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Karo3D", template: "%s · Karo3D" },
  description: "Design, share and order custom 3D printed objects.",
};

export const viewport: Viewport = { themeColor: "#0c0d0e", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <head>
        {/* repeat visits in the same session, and people who prefer reduced motion, skip the intro */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(matchMedia('(prefers-reduced-motion: reduce)').matches||sessionStorage.getItem('k3d-splash'))document.documentElement.classList.add('no-splash')}catch(e){}" }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Splash />
        <SplashController />
        <Suspense fallback={null}><RouteProgress /></Suspense>
        <AuthProvider>
          <Suspense fallback={<div className="h-14 border-b border-line" />}><SiteHeader /></Suspense>
          <div className="flex-1">{children}</div>
          <SiteFooter />
        </AuthProvider>
      </body>
    </html>
  );
}
