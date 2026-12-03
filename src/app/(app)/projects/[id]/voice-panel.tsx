"use client";

import { useActionState } from "react";
import { Check, Loader2, Mic, Trash2, Wand2 } from "lucide-react";
import { UploadButton } from "@/components/upload-button";
import { buttonClass, cn, inputClass, selectStyle } from "@/components/ui";
import { MAX_AUDIO_BYTES, VOICE_MODES, VOICES } from "@/lib/constants";
import type { FinishView } from "@/lib/data/project-workspace";
import { generateVoices, removeRecording, saveVoiceCast, saveVoiceMode } from "../finish-actions";

export function VoicePanel({ projectId, voice }: { projectId: string; voice: FinishView["voice"] }) {
  return (
    <div className="space-y-5">
      <form action={saveVoiceMode} className="grid gap-2 sm:grid-cols-3">
        <input type="hidden" name="projectId" value={projectId} />
        {VOICE_MODES.map((m) => {
          const active = voice.mode === m.value;
          return (
            <button
              key={m.value}
              type="submit"
              name="mode"
              value={m.value}
              className={cn(
                "rounded-xl border p-3 text-left transition",
                active ? "border-violet-500/60 bg-violet-500/15" : "border-white/10 bg-white/[0.03] hover:border-white/20",
              )}
            >
              <span className="flex items-center gap-2 text-sm font-medium text-white">
                {active && <Check className="size-4 text-violet-300" />} {m.label}
              </span>
              <span className="mt-1 block text-xs text-zinc-400">{m.help}</span>
            </button>
          );
        })}
      </form>

      {voice.mode === "tts" && <TtsSettings projectId={projectId} voice={voice} />}

      {voice.mode === "recording" && (
        <div className="space-y-3">
          {voice.recordingUrl ? (
            <>
              <audio src={voice.recordingUrl} controls preload="metadata" className="w-full" />
              <p className="text-xs text-zinc-500">
                {voice.recordingDuration ? `${voice.recordingDuration.toFixed(1)} seconds. ` : ""}If it is longer than the scenes, the last frame is held until it ends.
              </p>
              <div className="flex flex-wrap gap-2">
                <UploadButton url={`/api/projects/${projectId}/upload?kind=recording`} accept="audio/*" label="Replace recording" maxBytes={MAX_AUDIO_BYTES} className="w-48" />
                <form action={removeRecording}>
                  <input type="hidden" name="projectId" value={projectId} />
                  <button type="submit" className={cn(buttonClass.ghost, "text-xs")}>
                    <Trash2 className="size-3.5" /> Remove
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <UploadButton url={`/api/projects/${projectId}/upload?kind=recording`} accept="audio/*" label="Upload recording" maxBytes={MAX_AUDIO_BYTES} variant="primary" className="w-48" />
              <span className="text-xs text-zinc-500">mp3, wav, m4a, aac or ogg, up to {MAX_AUDIO_BYTES / 1024 / 1024} MB.</span>
            </div>
          )}
        </div>
      )}

      {voice.mode === "clip" && (
        <p className="flex items-center gap-2 text-sm text-zinc-400">
          <Mic className="size-4" /> Each scene uses the sound of its uploaded clip. Scenes without a clip are silent (music still plays).
        </p>
      )}
    </div>
  );
}

function TtsSettings({ projectId, voice }: { projectId: string; voice: FinishView["voice"] }) {
  const [castState, castAction, castPending] = useActionState(saveVoiceCast, undefined);
  const [genState, genAction, genPending] = useActionState(generateVoices, undefined);

  if (!voice.cast.length) return <p className="text-sm text-zinc-400">The script has no dialogue, so there is nothing to voice.</p>;

  return (
    <div className="space-y-4">
      <form action={castAction} className="space-y-3">
        <input type="hidden" name="projectId" value={projectId} />
        <div className="grid gap-3 sm:grid-cols-2">
          {voice.cast.map((c, i) => (
            <label key={c.speaker} className="flex items-center gap-3">
              <span className="w-28 shrink-0 truncate text-sm text-zinc-200" title={c.speaker}>
                {c.speaker}
              </span>
              <select style={selectStyle} name={`voice_${i}`} defaultValue={c.voice} className={inputClass}>
                {VOICES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={castPending} className={buttonClass.secondary}>
            {castPending && <Loader2 className="size-4 animate-spin" />} Save voices
          </button>
          {castState?.ok && <span className="text-sm text-emerald-300">{castState.ok}</span>}
          {castState?.error && <span className="text-sm text-red-300">{castState.error}</span>}
        </div>
      </form>

      <form action={genAction} className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
        <input type="hidden" name="projectId" value={projectId} />
        <button type="submit" disabled={genPending} className={buttonClass.primary}>
          {genPending ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          {genPending ? "Recording the voices..." : voice.voicedScenes ? "Generate AI voices again" : "Generate AI voices"}
        </button>
        <span className="text-sm text-zinc-500">
          {genPending
            ? "A few seconds per line."
            : `${voice.voicedScenes} of ${voice.scenesWithDialogue} scenes with dialogue have a voice. Free for now.`}
        </span>
        {genState?.ok && <span className="text-sm text-emerald-300">{genState.ok}</span>}
        {genState?.error && <span className="w-full text-sm text-red-300">{genState.error}</span>}
      </form>
    </div>
  );
}
