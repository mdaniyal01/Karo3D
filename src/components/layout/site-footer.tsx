import Link from "next/link";
import { mainNav } from "@/config/nav";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 py-10 text-sm text-fg-muted sm:px-6 md:flex-row md:items-center md:justify-between">
        <p>Karo3D</p>
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {mainNav.map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="hover:text-fg">{item.label}</Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
