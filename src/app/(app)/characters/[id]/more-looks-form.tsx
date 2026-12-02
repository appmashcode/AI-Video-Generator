"use client";

import { useActionState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { buttonClass, inputClass } from "@/components/ui";
import { IMAGE_CREDIT_COST, LOOKS_PER_BATCH } from "@/lib/constants";
import { generateMoreLooks } from "../actions";

export function MoreLooksForm({ id, dnaPrompt }: { id: string; dnaPrompt: string }) {
  const [state, action, pending] = useActionState(generateMoreLooks, undefined);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <textarea
        name="dnaPrompt"
        aria-label="Character DNA prompt"
        defaultValue={dnaPrompt}
        rows={5}
        maxLength={2000}
        className={`${inputClass} font-mono text-xs leading-relaxed`}
      />
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          {pending ? "Generating..." : `Generate ${LOOKS_PER_BATCH} more looks`}
        </button>
        <span className="text-sm text-zinc-500">Uses {LOOKS_PER_BATCH * IMAGE_CREDIT_COST} credits.</span>
        {state?.message && <span className="text-sm text-emerald-300">{state.message}</span>}
      </div>
      {state?.error && <p className="text-sm text-red-300">{state.error}</p>}
    </form>
  );
}
