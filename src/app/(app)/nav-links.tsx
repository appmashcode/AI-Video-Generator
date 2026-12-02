"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clapperboard, LayoutDashboard, Mic, Settings, UserRound } from "lucide-react";
import { cn } from "@/components/ui";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: Clapperboard },
  { href: "/characters", label: "Characters", icon: UserRound },
  { href: "/voice-to-video", label: "Voice → Video", icon: Mic },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

type Props = { highlight?: boolean; horizontal?: boolean };

export function NavLinks({ highlight = true, horizontal = false }: Props) {
  return highlight ? <ActiveNav horizontal={horizontal} /> : <NavList active={null} horizontal={horizontal} />;
}

function ActiveNav({ horizontal }: { horizontal: boolean }) {
  return <NavList active={usePathname()} horizontal={horizontal} />;
}

function NavList({ active, horizontal }: { active: string | null; horizontal: boolean }) {
  return (
    <nav className={horizontal ? "flex gap-1 overflow-x-auto" : "flex flex-col gap-1"}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const isActive = active === href || active?.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm transition",
              isActive ? "bg-violet-500/15 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100",
            )}
          >
            <Icon className={cn("size-4", isActive && "text-violet-400")} />
            <span className="flex-1">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
