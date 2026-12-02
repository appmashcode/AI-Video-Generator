"use client";

import { useActionState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { UploadButton } from "@/components/upload-button";
import { buttonClass, cn } from "@/components/ui";
import { MAX_AUDIO_BYTES } from "@/lib/constants";
import type { FinishView } from "@/lib/data/project-workspace";
import { removeMusic, saveFinish } from "../finish-actions";

/** Background music and caption settings. */
export function FinishPanel({ projectId, finish }: { projectId: string; finish: FinishView }) {
  const [state, action, pending] = useActionState(saveFinish, undefined);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-3">
        <p className="text-sm font-medium text-white">Background music</p>
        {finish.musicUrl ? (
          <>
            <audio src={finish.musicUrl} controls preload="metadata" className="w-full" />
            <div className="flex flex-wrap gap-2">
              <UploadButton url={`/api/projects/${projectId}/upload?kind=music`} accept="audio/*" label="Replace music" maxBytes={MAX_AUDIO_BYTES} className="w-40" />
              <form action={removeMusic}>
                <input type="hidden" name="projectId" value={projectId} />
                <button type="submit" className={cn(buttonClass.ghost, "text-xs")}>
                  <Trash2 className="size-3.5" /> Remove
                </button>
              </form>
            </div>
          </>
        ) : (
          <>
            <UploadButton url={`/api/projects/${projectId}/upload?kind=music`} accept="audio/*" label="Upload music" maxBytes={MAX_AUDIO_BYTES} className="w-40" />
            <p className="text-xs text-zinc-500">
              Optional. Use music you have the rights to, e.g. from the YouTube Audio Library or Pixabay Music. It loops and fades out at the end.
            </p>
          </>
        )}
      </div>

      <form action={action} className="space-y-4">
        <input type="hidden" name="projectId" value={projectId} />
        <label className="flex items-start gap-3">
          <input type="checkbox" name="captions" defaultChecked={finish.captions} className="mt-1 size-4 accent-violet-500" />
          <span>
            <span className="block text-sm font-medium text-white">Burn in captions</span>
            <span className="block text-xs text-zinc-400">Bold words that light up as they are spoken.</span>
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-white">Music volume</span>
          <input type="range" name="musicVolume" min={0} max={60} step={5} defaultValue={finish.musicVolume} className="w-full accent-violet-500" />
          <span className="text-xs text-zinc-500">Quiet keeps the voice clear. 15 is a good start.</span>
        </label>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={pending} className={buttonClass.secondary}>
            {pending && <Loader2 className="size-4 animate-spin" />} Save
          </button>
          {state?.ok && <span className="text-sm text-emerald-300">{state.ok}</span>}
          {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
        </div>
      </form>
    </div>
  );
}
