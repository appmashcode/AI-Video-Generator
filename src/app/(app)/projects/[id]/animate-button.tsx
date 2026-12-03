"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Loader2 } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";
import type { SceneView } from "@/lib/data/project-workspace";
import { makeAnimation } from "../finish-actions";

/** Free local image-to-video (Wan 2.2): the whole keyframe moves. Slow on this PC, so it shows a progress bar. */
export function AnimateButton({ projectId, scene }: { projectId: string; scene: SceneView }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(makeAnimation, undefined);
  const { status, progress, error, available } = scene.animate;
  const busy = status === "queued" || status === "running";

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [busy, router]);

  if (!available) return null;
  const percent = Math.round(progress * 100);

  return (
    <form action={action} className="space-y-1.5">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="sceneId" value={scene.id} />
      <button
        type="submit"
        disabled={pending || busy || !scene.keyframeUrl}
        title={scene.keyframeUrl ? "Turn the keyframe into a moving clip (free, on this computer, slow)" : "Make the keyframe first."}
        className={cn(buttonClass.secondary, "w-full justify-center px-2 py-1.5 text-xs")}
      >
        {pending || busy ? <Loader2 className="size-3.5 animate-spin" /> : <Clapperboard className="size-3.5 text-violet-300" />}
        {busy ? (status === "queued" ? "Waiting..." : `Animating ${percent}%`) : "Animate scene"}
      </button>
      {busy && (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${Math.max(3, percent)}%` }} />
        </div>
      )}
      <p className="text-[11px] leading-snug text-zinc-500">
        {busy ? "Free, on this PC. This can take 10 to 30 minutes." : scene.keyframeUrl ? "Free. The whole scene moves (slow)." : "Make the keyframe first."}
      </p>
      {status === "failed" && error && !busy && <p className="text-[11px] text-red-300">{error}</p>}
      {state?.error && <p className="text-[11px] text-red-300">{state.error}</p>}
    </form>
  );
}
