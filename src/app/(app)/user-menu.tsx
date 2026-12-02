import { Coins, LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "../(auth)/actions";

export async function UserMenu() {
  const user = await getCurrentUser();
  return (
    <div className="space-y-3">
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
