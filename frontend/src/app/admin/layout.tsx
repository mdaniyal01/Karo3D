"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useRequireAdmin } from "@/components/auth/auth-provider";
import { Loading } from "@/components/ui/misc";

const links = [
  ["/admin", "Overview"], ["/admin/requests", "Requests"], ["/admin/orders", "Print orders"], ["/admin/payments", "Payments"], ["/admin/manufacturing", "Manufacturing"], ["/admin/finance", "Finance"], ["/admin/models", "Models"], ["/admin/challenges", "Challenges"],
  ["/admin/users", "Users"], ["/admin/reports", "Reports"], ["/admin/materials", "Materials"], ["/admin/audit", "Audit log"],
] as const;

function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:flex-col">
        {links.map(([href, label]) => {
          const active = href === "/admin" ? path === href : path.startsWith(href);
          return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`whitespace-nowrap rounded-control px-3 py-2 text-sm ${active ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg"}`}>{label}</Link>;
        })}
    </nav>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, denied } = useRequireAdmin();
  if (!user) return <Loading />;
  if (denied) return <main className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6"><h1 className="text-2xl font-semibold">Admin only</h1><p className="mt-2 text-fg-muted">Your account does not have admin access.</p></main>;
  return (
    <div className="mx-auto grid max-w-[1280px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[200px_1fr]">
      <Suspense fallback={<nav aria-label="Admin" />}><AdminNav /></Suspense>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
