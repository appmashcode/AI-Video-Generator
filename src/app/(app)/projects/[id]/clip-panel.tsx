import { Trash2, VolumeX } from "lucide-react";
import { UploadButton } from "@/components/upload-button";
import { buttonClass, cn } from "@/components/ui";
import { MAX_CLIP_BYTES } from "@/lib/constants";
import { removeClip } from "../finish-actions";

/** The scene's uploaded video clip: preview, replace and remove. */
export function ClipPanel({
  projectId,
  sceneId,
  url,
  duration,
  hasAudio,
}: {
  projectId: string;
  sceneId: string;
  url: string | null;
  duration: number | null;
  hasAudio: boolean;
}) {
  const uploadUrl = `/api/projects/${projectId}/upload?kind=clip&sceneId=${sceneId}`;
  return (
    <div className="space-y-2 border-t border-white/10 pt-3">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Clip</p>
      {url ? (
        <>
          <video src={url} controls preload="metadata" playsInline className="w-full rounded-lg border border-white/10 bg-black" />
          <p className="flex items-center gap-1 text-xs text-zinc-500">
            {duration ? `${duration.toFixed(1)}s` : ""}
            {!hasAudio && (
              <>
                <VolumeX className="ml-1 size-3" /> no sound
              </>
            )}
          </p>
          <UploadButton url={uploadUrl} accept="video/*" label="Replace clip" maxBytes={MAX_CLIP_BYTES} />
          <form action={removeClip}>
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="sceneId" value={sceneId} />
            <button type="submit" className={cn(buttonClass.ghost, "w-full justify-center px-2 py-1.5 text-xs")}>
              <Trash2 className="size-3.5" /> Remove clip
            </button>
          </form>
        </>
      ) : (
        <>
          <UploadButton url={uploadUrl} accept="video/*" label="Upload clip" maxBytes={MAX_CLIP_BYTES} />
          <p className="text-[11px] leading-snug text-zinc-500">No clip? The keyframe is used with a slow zoom.</p>
        </>
      )}
    </div>
  );
}
