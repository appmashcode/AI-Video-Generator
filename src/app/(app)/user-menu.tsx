import Link from "next/link";
import { Coins, ImageIcon, LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getActiveAccountSummary } from "@/lib/data/ai-accounts";
import { logout } from "../(auth)/actions";

export async function UserMenu() {
  // The user (a request-time read) comes first, so the usage lookup below never runs during prerendering.
  const user = await getCurrentUser();
  const ai = await getActiveAccountSummary();
  const tone = ai.exhausted || ai.percent >= 90 ? "bg-red-500" : ai.percent >= 70 ? "bg-amber-400" : "bg-emerald-400";
  return (
    <div className="space-y-3">
      <Link href="/settings#ai-accounts" className="block space-y-1.5 rounded-lg border border-white/10 px-3 py-2 transition hover:border-white/20" title="AI account usage">
        <span className="flex items-center justify-between gap-2 text-xs text-zinc-300">
          <span className="flex items-center gap-1.5 truncate">
            <ImageIcon className="size-3.5 shrink-0" /> {ai.multiple ? `AI: ${ai.label}` : "Images today"}
          </span>
          <span className={ai.exhausted ? "text-red-300" : "text-zinc-400"}>{ai.exhausted ? "used up" : `${ai.keyframesLeft} left`}</span>
        </span>
        <span className="block h-1.5 overflow-hidden rounded-full bg-white/10">
          <span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.max(3, ai.percent)}%` }} />
        </span>
      </Link>
      <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
        <Coins className="size-4" />
        {user.credits} credits
      </div>
      <div className="flex items-center gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-violet-600/30 text-sm font-medium text-violet-200">
          {user.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs text-zinc-500">{user.email}</p>
        </div>
        <form action={logout}>
          <button type="submit" title="Log out" className="rounded-lg p-2 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-200">
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
