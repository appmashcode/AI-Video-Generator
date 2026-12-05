"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clapperboard, LayoutDashboard, Mic, Settings, UserRound } from "lucide-react";
import { cn } from "@/components/ui";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, section: "Create" },
  { href: "/projects", label: "Projects", icon: Clapperboard, section: "Create" },
  { href: "/characters", label: "Characters", icon: UserRound, section: "Create" },
  { href: "/voice-to-video", label: "Voice → Video", icon: Mic, section: "Create" },
  { href: "/settings", label: "Settings", icon: Settings, section: "Account" },
] as const;

const SECTIONS = ["Create", "Account"] as const;

type Props = { highlight?: boolean; horizontal?: boolean; counts?: Record<string, number> };

export function NavLinks({ highlight = true, horizontal = false, counts }: Props) {
  return highlight ? <ActiveNav horizontal={horizontal} counts={counts} /> : <NavList active={null} horizontal={horizontal} counts={counts} />;
}

function ActiveNav({ horizontal, counts }: { horizontal: boolean; counts?: Record<string, number> }) {
  return <NavList active={usePathname()} horizontal={horizontal} counts={counts} />;
}

function NavList({ active, horizontal, counts }: { active: string | null; horizontal: boolean; counts?: Record<string, number> }) {
  const isActive = (href: string) => active === href || !!active?.startsWith(`${href}/`);

  // Phones: one scrolling row of pills.
  if (horizontal) {
    return (
      <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition",
              isActive(href) ? "border-violet-500/40 bg-violet-500/15 text-white" : "border-white/10 text-zinc-400 hover:text-zinc-100",
            )}
          >
            <Icon className={cn("size-4", isActive(href) && "text-violet-300")} />
            {label}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav className="space-y-5">
      {SECTIONS.map((section) => (
        <div key={section}>
          <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-600">{section}</p>
          <div className="flex flex-col gap-0.5">
            {NAV.filter((n) => n.section === section).map(({ href, label, icon: Icon }) => {
              const on = isActive(href);
              const count = counts?.[href];
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition",
                    on ? "bg-gradient-to-r from-violet-500/20 to-fuchsia-500/5 text-white" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100",
                  )}
                >
                  {/* accent bar on the active page */}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute -left-4 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-violet-400 to-fuchsia-500 transition-opacity",
                      on ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg border transition",
                      on
                        ? "border-violet-400/30 bg-violet-500/20 text-violet-200 shadow-md shadow-violet-900/40"
                        : "border-white/5 bg-white/[0.03] text-zinc-500 group-hover:text-zinc-300",
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="flex-1 truncate font-medium">{label}</span>
                  {count ? (
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] tabular-nums", on ? "bg-violet-500/25 text-violet-100" : "bg-white/5 text-zinc-500")}>{count}</span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
