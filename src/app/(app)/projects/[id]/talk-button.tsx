"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageCircle } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";
import type { SceneView } from "@/lib/data/project-workspace";
import { makeTalking } from "../finish-actions";

/** Free local talking clip: the character's face in the keyframe speaks the scene's AI voice. */
export function TalkButton({ projectId, scene }: { projectId: string; scene: SceneView }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(makeTalking, undefined);
  const busy = scene.talk.status === "queued" || scene.talk.status === "running";

  // While the GPU works, refresh now and then so the clip appears when it is ready.
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [busy, router]);

  if (!scene.talk.available || !scene.dialogue.length) return null;

  const blocked = !scene.keyframeUrl ? "Make the keyframe first." : !scene.voiceUrl ? "Generate the AI voices first." : null;

  return (
    <form action={action} className="space-y-1.5">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="sceneId" value={scene.id} />
      <button
        type="submit"
        disabled={pending || busy || !!blocked}
        title={blocked ?? "Animate the face in the keyframe so it speaks this scene's voice (free, on this computer)"}
        className={cn(buttonClass.secondary, "w-full justify-center px-2 py-1.5 text-xs")}
      >
        {pending || busy ? <Loader2 className="size-3.5 animate-spin" /> : <MessageCircle className="size-3.5 text-violet-300" />}
        {busy ? (scene.talk.status === "queued" ? "Waiting..." : "Animating...") : scene.clipUrl ? "Make it talk again" : "Make it talk"}
      </button>
      <p className="text-[11px] leading-snug text-zinc-500">
        {busy ? "About 1 to 3 minutes per scene on this PC." : blocked ?? "Free. Moves the face and mouth with the voice."}
      </p>
      {scene.talk.status === "failed" && scene.talk.error && !busy && <p className="text-[11px] text-red-300">{scene.talk.error}</p>}
      {state?.error && <p className="text-[11px] text-red-300">{state.error}</p>}
    </form>
  );
}
