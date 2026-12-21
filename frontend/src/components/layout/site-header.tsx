"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { NotificationsMenu } from "./notifications-menu";
import { mainNav } from "@/config/nav";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const { user, logout } = useAuth();

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className={`sticky top-0 z-40 border-b backdrop-blur-xl transition-[background-color,border-color] duration-300 ${scrolled ? "border-line-strong bg-bg/75" : "border-line bg-bg/90"}`}>
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label="Karo3D home" className="shrink-0">
          <Image src="/brand/karo3d-logo.png" alt="Karo3D" width={1200} height={400} className="h-8 w-auto mix-blend-lighten" priority />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
          {mainNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`whitespace-nowrap rounded-control px-3 py-1.5 text-sm transition-colors ${
                isActive(item.href) ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <form action="/explore" role="search" className="ml-auto hidden 2xl:block">
          <input name="q" type="search" placeholder="Search models" aria-label="Search models"
            className="h-9 w-48 rounded-control border border-line-strong bg-surface-1 px-3 text-sm outline-none placeholder:text-fg-subtle focus:border-accent" />
        </form>
        <div className="ml-auto hidden items-center gap-2 xl:flex 2xl:ml-0">
          {user === undefined ? null : user ? (
            <>
              {user.role === "admin" && <Link href="/admin" className="rounded-control px-3 py-1.5 text-sm text-accent hover:bg-surface-2">Admin</Link>}
              <NotificationsMenu />
              <Link href="/studio" className="rounded-control px-3 py-1.5 text-sm text-fg hover:bg-surface-2">@{user.username}</Link>
              <button type="button" onClick={() => void logout()} className="whitespace-nowrap rounded-control px-3 py-1.5 text-sm text-fg-muted hover:text-fg">Sign out</button>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-control px-3 py-1.5 text-sm text-fg-muted hover:text-fg">Sign in</Link>
              <Link href="/signup" className="rounded-control bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink hover:bg-accent-strong">Create account</Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="ml-auto flex h-9 w-9 items-center justify-center rounded-control border border-line-strong text-fg-muted hover:text-fg xl:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            {open ? <path d="M4 4l10 10M14 4L4 14" /> : <path d="M3 5h12M3 9h12M3 13h12" />}
          </svg>
        </button>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="border-t border-line bg-bg px-4 py-3 xl:hidden">
          <ul className="flex flex-col">
            {mainNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`block rounded-control px-3 py-3 text-base ${isActive(item.href) ? "bg-surface-2 text-fg" : "text-fg-muted"}`}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2 border-t border-line pt-3">
            {user === undefined ? null : user ? (
              <button type="button" onClick={() => { setOpen(false); void logout(); }} className="flex h-10 flex-1 items-center justify-center rounded-control border border-line-strong text-sm">Sign out @{user.username}</button>
            ) : (
              <>
                <Link href="/login" onClick={() => setOpen(false)} className="flex h-10 flex-1 items-center justify-center rounded-control border border-line-strong text-sm">Sign in</Link>
                <Link href="/signup" onClick={() => setOpen(false)} className="flex h-10 flex-1 items-center justify-center rounded-control bg-accent text-sm font-medium text-accent-ink">Create account</Link>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
