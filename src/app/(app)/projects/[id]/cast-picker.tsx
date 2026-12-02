"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2, Plus, UserRound } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { MAX_PROJECT_CHARACTERS } from "@/lib/constants";
import type { CastMember } from "@/lib/data/project-workspace";
import { setProjectCharacters } from "../script-actions";

export function CastPicker({ projectId, library, selected }: { projectId: string; library: CastMember[]; selected: string[] }) {
  const [state, action, pending] = useActionState(setProjectCharacters, undefined);

  if (!library.length) {
    return (
      <div className="flex flex-wrap items-center gap-4">
        <p className="text-sm text-zinc-400">You have no characters yet. Create one so the script can use it.</p>
        <Link href="/characters/new" className={buttonClass.secondary}>
          <Plus className="size-4" /> Create a character
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="projectId" value={projectId} />
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {library.map((c) => (
          <label
            key={c.id}
            className="group cursor-pointer overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] transition has-[:checked]:border-violet-500/70 has-[:checked]:ring-2 has-[:checked]:ring-violet-500/30"
          >
            <input type="checkbox" name="characterIds" value={c.id} defaultChecked={selected.includes(c.id)} className="sr-only" />
            <div className="aspect-square bg-white/5">
              {c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.imageUrl} alt="" className="size-full object-cover" />
              ) : (
                <UserRound className="m-auto mt-6 size-8 text-zinc-600" />
              )}
            </div>
            <p className="truncate px-2 py-1.5 text-center text-xs text-zinc-300 group-has-[:checked]:text-white">{c.name}</p>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.secondary}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Save cast
        </button>
        <span className="text-xs text-zinc-500">Pick up to {MAX_PROJECT_CHARACTERS}. The script will use them by name.</span>
        {state?.ok && <span className="text-sm text-emerald-300">{state.ok}</span>}
        {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
      </div>
    </form>
  );
}
