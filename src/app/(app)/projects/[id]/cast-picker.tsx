"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";
import { buttonClass } from "@/components/ui";
import type { CastRow } from "@/lib/cast";
import type { CastMember } from "@/lib/data/project-workspace";
import { CastEditor, type StoryContext } from "../cast-editor";
import { setProjectCast } from "../script-actions";

/** The project's cast on the project page: edit who plays which part, then save. */
export function CastPicker({ projectId, library, initial, story }: { projectId: string; library: CastMember[]; initial: CastRow[]; story: StoryContext }) {
  const [state, action, pending] = useActionState(setProjectCast, undefined);
  const [rows, setRows] = useState<CastRow[]>(initial);
  const changed = JSON.stringify(rows.filter((r) => r.name.trim())) !== JSON.stringify(initial);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="projectId" value={projectId} />
      <CastEditor library={library} rows={rows} onChange={setRows} story={() => story} />
      <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-3">
        <button type="submit" disabled={pending || !changed} className={buttonClass.secondary}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Save cast
        </button>
        <span className="text-xs text-zinc-500">The script is written for this cast. Saved characters keep their look; AI designs the rest.</span>
        {state?.ok && <span className="text-sm text-emerald-300">{state.ok}</span>}
        {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
      </div>
    </form>
  );
}
