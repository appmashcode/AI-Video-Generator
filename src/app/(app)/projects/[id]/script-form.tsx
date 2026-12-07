"use client";

import { useActionState } from "react";
import { Loader2, Wand2 } from "lucide-react";
import { AiFillButton } from "@/components/ai-fill-button";
import { buttonClass, inputClass } from "@/components/ui";
import { SCRIPT_LENGTHS } from "@/lib/constants";
import { generateScript } from "../script-actions";

export function ScriptForm({
  projectId,
  targetSeconds,
  instructions = "",
  hasScript,
}: {
  projectId: string;
  targetSeconds: number;
  instructions?: string;
  hasScript: boolean;
}) {
  const [state, action, pending] = useActionState(generateScript, undefined);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="projectId" value={projectId} />
      <div>
        <p className="mb-1.5 text-sm font-medium text-zinc-300">Video length</p>
        <div className="flex flex-wrap gap-2">
          {SCRIPT_LENGTHS.map((l) => (
            <label
              key={l.value}
              className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-300 transition has-[:checked]:border-violet-500/60 has-[:checked]:bg-violet-500/15 has-[:checked]:text-white"
            >
              <input type="radio" name="targetSeconds" value={l.value} defaultChecked={l.value === targetSeconds} className="sr-only" />
              {l.label}
            </label>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor="instructions" className="block text-sm font-medium text-zinc-300">
            Extra instructions (optional)
          </label>
          <AiFillButton targetId="instructions" kind="script-instructions" projectId={projectId} />
        </div>
        <textarea
          id="instructions"
          name="instructions"
          rows={2}
          maxLength={1000}
          defaultValue={instructions}
          className={inputClass}
          placeholder="e.g. Make the ending a surprise. Add a funny line from a guard. Keep it under 5 scenes."
        />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          {pending ? "Writing and polishing..." : hasScript ? "Rewrite script" : "Write script"}
        </button>
        <span className="text-sm text-zinc-500">
          {pending ? "A draft, then a second pass that sharpens it: about 30 to 90 seconds." : hasScript ? "This replaces the script, keyframes, clips and voices." : "Free for now."}
        </span>
      </div>
      {state?.error && <p className="text-sm text-red-300">{state.error}</p>}
    </form>
  );
}
