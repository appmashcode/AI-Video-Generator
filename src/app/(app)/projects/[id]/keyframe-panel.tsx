"use client";

import { useActionState } from "react";
import { Download, ImageIcon, Loader2, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";
import type { AspectRatio } from "@/lib/constants";
import { generateAllKeyframes, generateKeyframe } from "../script-actions";

const ASPECT_CLASS: Record<AspectRatio, string> = { "9:16": "aspect-[9/16]", "16:9": "aspect-video", "1:1": "aspect-square" };

/** First-frame preview for one scene, with generate / regenerate / download. */
export function KeyframePanel({
  projectId,
  sceneId,
  sceneNumber,
  url,
  check,
  aspectRatio,
}: {
  projectId: string;
  sceneId: string;
  sceneNumber: number;
  url: string | null;
  check: string | null;
  aspectRatio: AspectRatio;
}) {
  const [state, action, pending] = useActionState(generateKeyframe, undefined);

  return (
    <div className="space-y-2">
      <div className={cn("relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]", ASPECT_CLASS[aspectRatio])}>
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" title="Open full size">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Scene ${sceneNumber} keyframe`} className="size-full object-cover" />
          </a>
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-xs text-zinc-500">
            <ImageIcon className="size-6 text-zinc-600" />
            No keyframe yet
          </div>
        )}
        {pending && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-xs text-zinc-200">
            <Loader2 className="size-5 animate-spin" />
            Drawing...
          </div>
        )}
      </div>
      <form action={action}>
        <input type="hidden" name="projectId" value={projectId} />
        <input type="hidden" name="sceneId" value={sceneId} />
        <button type="submit" disabled={pending} className={cn(buttonClass.secondary, "w-full px-2 py-2 text-xs")}>
          {url ? <RefreshCw className="size-3.5" /> : <Sparkles className="size-3.5" />}
          {url ? "Redo keyframe" : "Make keyframe"}
        </button>
      </form>
      {url && (
        <a href={`${url}?download=1`} className={cn(buttonClass.ghost, "w-full justify-center px-2 py-1.5 text-xs")}>
          <Download className="size-3.5" /> Download
        </a>
      )}
      {check && !pending && (
        <details className="group rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">
          <summary className="flex cursor-pointer list-none items-center gap-1.5" title="An AI looked at this picture and compared it with the scene. Click for details.">
            <TriangleAlert className="size-3.5 shrink-0" />
            May not fit the scene
          </summary>
          <p className="mt-1.5 leading-relaxed text-amber-100/90">{check}</p>
          <p className="mt-1.5 text-amber-200/70">Edit the scene or redo the keyframe.</p>
        </details>
      )}
      {state?.error && <p className="text-xs text-red-300">{state.error}</p>}
    </div>
  );
}

/** One button that makes keyframes for every scene still missing one. */
export function GenerateAllKeyframes({ projectId, missing }: { projectId: string; missing: number }) {
  const [state, action, pending] = useActionState(generateAllKeyframes, undefined);
  if (!missing && !state) return null;

  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="projectId" value={projectId} />
      {missing > 0 && (
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {pending ? "Drawing keyframes..." : `Generate ${missing} missing keyframe${missing === 1 ? "" : "s"}`}
        </button>
      )}
      <span className="text-sm text-zinc-500">
        {pending ? "About 5 to 30 seconds per scene." : missing > 0 ? `Uses ${missing} of today's free images.` : ""}
      </span>
      {state?.ok && <span className="text-sm text-emerald-300">{state.ok}</span>}
      {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
    </form>
  );
}
