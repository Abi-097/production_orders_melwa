"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Access } from "@/lib/types";

export interface Tab {
  href: string;
  label: string;
  short: string; // label used on phones
  access: Access;
}

export function NavTabs({ tabs }: { tabs: Tab[] }) {
  const pathname = usePathname();
  return (
    <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pt-3 [scrollbar-width:none] sm:px-4">
      {tabs.map((t) => {
        const active = pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`-mb-px shrink-0 whitespace-nowrap rounded-t-md border px-3 py-2 text-sm font-medium sm:px-4 ${
              active
                ? "border-slate-200 border-b-white bg-white text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span className="sm:hidden">{t.short}</span>
            <span className="hidden sm:inline">{t.label}</span>
            {t.access === "read" && <span className="ml-1.5 text-xs font-normal text-slate-400">(read-only)</span>}
            {!t.access && <span className="ml-1.5 text-xs font-normal text-slate-400">(no access)</span>}
          </Link>
        );
      })}
    </nav>
  );
}
