import Link from "next/link";
import { requireUser } from "@/lib/server/db";
import { logoutAction } from "@/lib/server/actions";
import { NavTabs, type Tab } from "@/components/nav-tabs";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const tabs: Tab[] = [
    { href: "/production-order", label: "Production Order", short: "Production", access: user.permissions.production_order },
    { href: "/slitting-order", label: "Slitting Production Order", short: "Slitting", access: user.permissions.slitting_order },
  ];
  if (user.is_super) tabs.push({ href: "/users", label: "Users", short: "Users", access: "write" });

  return (
    <div className="flex flex-1 flex-col">
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 pt-3 sm:px-4">
          <span className="truncate font-bold tracking-tight">Production App</span>
          <div className="flex shrink-0 items-center gap-2 text-sm sm:gap-3">
            <Link href="/account" className="flex items-center gap-1 py-1 text-slate-600 hover:text-slate-900">
              <span className="max-w-[9rem] truncate">{user.username}</span>
              {user.is_super && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">Super</span>}
            </Link>
            <form action={logoutAction}>
              <button className="rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-50 sm:py-1">Sign out</button>
            </form>
          </div>
        </div>
        <NavTabs tabs={tabs} />
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4 sm:py-6 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}
