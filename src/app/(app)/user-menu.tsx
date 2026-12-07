import Link from "next/link";
import { ChevronRight, ImageIcon, LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getActiveAccountSummary } from "@/lib/data/ai-accounts";
import { logout } from "../(auth)/actions";

export async function UserMenu() {
  // The user (a request-time read) comes first, so the usage lookup below never runs during prerendering.
  const user = await getCurrentUser();
  const ai = await getActiveAccountSummary();
  const level = ai.exhausted || ai.percent >= 90 ? "red" : ai.percent >= 70 ? "amber" : "green";
  const bar = { red: "from-red-500 to-rose-400", amber: "from-amber-400 to-orange-400", green: "from-emerald-400 to-teal-300" }[level];

  return (
    <div className="space-y-3">
      <Link
        href="/settings#ai-accounts"
        className="group block rounded-xl border border-white/10 bg-white/[0.03] p-3 transition hover:border-violet-500/30 hover:bg-white/[0.05]"
        title="About how many 30-second videos (6 AI images each) you can still make today. Click to manage AI accounts."
      >
        <span className="flex items-center gap-2">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-violet-500/15 text-violet-300">
            <ImageIcon className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium text-zinc-200">Images today</span>
            {ai.multiple && <span className="block truncate text-[11px] text-zinc-500">Account: {ai.label}</span>}
          </span>
          <ChevronRight className="size-3.5 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-zinc-400" />
        </span>
        <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-white/10">
          {/* how much of today's free images is used, like the meter in Settings */}
          <span className={`block h-full rounded-full bg-gradient-to-r ${bar}`} style={{ width: `${Math.max(3, ai.percent)}%` }} />
        </span>
        <span className="mt-1.5 flex items-center justify-between text-[11px]">
          {ai.exhausted ? (
            ai.backup && !ai.backupBlocked ? (
              <span className="font-medium text-emerald-300">Cloudflare used up · Gemini on</span>
            ) : ai.backupBlocked ? (
              <span className="font-medium text-red-300" title="Google refused images for this Gemini key (it needs billing)">
                Used up · Gemini refused
              </span>
            ) : (
              <span className="font-medium text-red-300">Used up for today</span>
            )
          ) : (
            <span className="text-zinc-400">
              ~{ai.videos.s30} video{ai.videos.s30 === 1 ? "" : "s"} · {ai.keyframesLeft} images left
            </span>
          )}
          <span className="tabular-nums text-zinc-600">{ai.percent}% used</span>
        </span>
      </Link>

      <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-2">
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-600 text-sm font-semibold text-white ring-2 ring-violet-500/20">
          {user.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{user.name}</p>
          <p className="truncate text-xs text-zinc-500" title={user.email}>
            {user.email}
          </p>
        </div>
        <form action={logout}>
          <button type="submit" title="Log out" aria-label="Log out" className="rounded-lg p-2 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-300">
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
