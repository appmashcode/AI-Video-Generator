import Link from "next/link";
import { Suspense } from "react";
import { Logo, Skeleton } from "@/components/ui";
import { NavLinks } from "./nav-links";
import { UserMenu } from "./user-menu";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/10 bg-black/20 p-4 md:flex">
        <Link href="/dashboard" className="mb-8 px-2 pt-1">
          <Logo />
        </Link>
        <Suspense fallback={<NavLinks highlight={false} />}>
          <NavLinks />
        </Suspense>
        <div className="mt-auto border-t border-white/10 pt-4">
          <Suspense fallback={<Skeleton className="h-20" />}>
            <UserMenu />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="space-y-3 border-b border-white/10 px-4 py-3 md:hidden">
          <Logo />
          <Suspense fallback={<NavLinks highlight={false} horizontal />}>
            <NavLinks horizontal />
          </Suspense>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
      </div>
    </div>
  );
}
