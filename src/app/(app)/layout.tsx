import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { buttonClass, cn, Logo, Skeleton } from "@/components/ui";
import { getNavCounts } from "@/lib/data/nav";
import { NavLinks } from "./nav-links";
import { UserMenu } from "./user-menu";

/** The sidebar menu with how many projects and characters there are (read per request). */
async function SidebarNav() {
  const counts = await getNavCounts();
  return <NavLinks counts={counts} />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-hidden border-r border-white/10 bg-gradient-to-b from-violet-950/30 via-zinc-950/60 to-black/40 p-4 md:flex">
        <div aria-hidden className="pointer-events-none absolute -left-20 -top-24 size-64 rounded-full bg-violet-600/15 blur-3xl" />

        <Link href="/dashboard" className="relative mb-6 px-2 pt-1">
          <Logo />
        </Link>

        <Link href="/projects/new" className={cn(buttonClass.primary, "relative mb-6 w-full")}>
          <Plus className="size-4" /> New project
        </Link>

        <div className="relative -mx-4 min-h-0 flex-1 overflow-y-auto px-4">
          <Suspense fallback={<NavLinks highlight={false} />}>
            <SidebarNav />
          </Suspense>
        </div>

        <div className="relative mt-4">
          <Suspense fallback={<Skeleton className="h-36" />}>
            <UserMenu />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="space-y-3 border-b border-white/10 bg-black/20 px-4 py-3 md:hidden">
          <div className="flex items-center justify-between">
            <Logo />
            <Link
              href="/projects/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 text-sm font-medium text-white shadow-lg shadow-violet-900/30"
            >
              <Plus className="size-4" /> New
            </Link>
          </div>
          <Suspense fallback={<NavLinks highlight={false} horizontal />}>
            <NavLinks horizontal />
          </Suspense>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
