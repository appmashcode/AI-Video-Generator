"use client";

import { useState, useTransition } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { cn } from "@/components/ui";
import { suggestText, type FillKind } from "@/app/(app)/suggest-actions";

/** Fills one form field (found by id) with an AI suggestion. Works with controlled and plain inputs. */
export function AiFillButton({
  targetId,
  kind,
  projectId,
  characterId,
  sceneId,
  className,
}: {
  targetId: string;
  kind: FillKind;
  projectId?: string;
  characterId?: string;
  sceneId?: string;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const fill = () =>
    start(async () => {
      setError(null);
      const el = document.getElementById(targetId) as HTMLInputElement | HTMLTextAreaElement | null;
      const r = await suggestText({ kind, projectId, characterId, sceneId, current: el?.value });
      if (!r.ok) return setError(r.error);
      if (!el) return;
      // Use the native setter + an input event so React state (if any) updates too.
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, r.data);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.focus();
    });

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {error && <span className="text-xs text-red-300">{error}</span>}
      <button
        type="button"
        onClick={fill}
        disabled={pending}
        className="inline-flex items-center gap-1.5 rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-1 text-xs text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
        {pending ? "Writing..." : "Generate with AI"}
      </button>
    </span>
  );
}
