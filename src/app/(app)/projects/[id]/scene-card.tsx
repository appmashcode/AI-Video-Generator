"use client";

import { useActionState, useState } from "react";
import { Camera, Clock, Loader2, MapPin, MessageSquare, Move, Pencil, Trash2, X } from "lucide-react";
import { AiFillButton } from "@/components/ai-fill-button";
import { CopyButton } from "@/components/copy-button";
import { ConfirmButton } from "@/components/confirm-button";
import { Badge, buttonClass, Card, inputClass } from "@/components/ui";
import type { AspectRatio } from "@/lib/constants";
import type { SceneView } from "@/lib/data/project-workspace";
import { deleteScene, updateScene } from "../script-actions";
import { ClipPanel } from "./clip-panel";
import { KeyframePanel } from "./keyframe-panel";
import { TalkButton } from "./talk-button";
import { AnimateButton } from "./animate-button";
import { SoundChips, SoundPicker } from "./scene-sounds";

/** What each scene does for the story, as the script writer marked it. */
const BEAT_LABEL: Record<string, { label: string; hint: string; tone: string }> = {
  hook: { label: "Hook", hint: "Stops the scroll in the first seconds", tone: "border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200" },
  setup: { label: "Setup", hint: "Shows who wants what", tone: "border-sky-400/30 bg-sky-500/10 text-sky-200" },
  build: { label: "Build", hint: "Raises the stakes", tone: "border-amber-400/30 bg-amber-500/10 text-amber-200" },
  twist: { label: "Twist", hint: "The surprise turn", tone: "border-violet-400/30 bg-violet-500/10 text-violet-200" },
  payoff: { label: "Payoff", hint: "The punchline or ending", tone: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" },
};

export function SceneCard({ projectId, scene, aspectRatio }: { projectId: string; scene: SceneView; aspectRatio: AspectRatio }) {
  const [editing, setEditing] = useState(false);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-violet-500/15 text-sm font-semibold text-violet-300">
            {scene.number}
          </span>
          <Badge>
            <Clock className="mr-1 size-3" /> {Number.isInteger(scene.durationSec) ? scene.durationSec : scene.durationSec.toFixed(1)}s
          </Badge>
          {scene.beat && BEAT_LABEL[scene.beat] && (
            <span title={BEAT_LABEL[scene.beat].hint} className={`rounded-full border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${BEAT_LABEL[scene.beat].tone}`}>
              {BEAT_LABEL[scene.beat].label}
            </span>
          )}
          {scene.place && (
            <Badge>
              <MapPin className="mr-1 size-3" /> {scene.place}
            </Badge>
          )}
          {scene.cast.map((name) => (
            <Badge key={name} tone="violet">
              {name}
            </Badge>
          ))}
        </div>
        <div className="flex gap-1">
          <button type="button" onClick={() => setEditing((v) => !v)} className={buttonClass.ghost}>
            {editing ? <X className="size-4" /> : <Pencil className="size-4" />}
            {editing ? "Cancel" : "Edit"}
          </button>
          {!editing && (
            <form action={deleteScene}>
              <input type="hidden" name="projectId" value={projectId} />
              <input type="hidden" name="sceneId" value={scene.id} />
              <ConfirmButton
                heading={`Delete scene ${scene.number}?`}
                message="Its keyframe, clip and voice are removed too."
                className={buttonClass.ghost}
                title="Delete scene"
              >
                <Trash2 className="size-4" />
              </ConfirmButton>
            </form>
          )}
        </div>
      </div>

      {editing ? (
        <SceneEditor projectId={projectId} scene={scene} onSaved={() => setEditing(false)} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
          <div className="space-y-3">
            <KeyframePanel
              projectId={projectId}
              sceneId={scene.id}
              sceneNumber={scene.number}
              url={scene.keyframeUrl}
              check={scene.keyframeCheck}
              aspectRatio={aspectRatio}
            />
            <ClipPanel
              projectId={projectId}
              sceneId={scene.id}
              url={scene.clipUrl}
              duration={scene.clipDuration}
              hasAudio={scene.clipHasAudio}
            />
            <TalkButton projectId={projectId} scene={scene} />
            <AnimateButton projectId={projectId} scene={scene} />
          </div>
          <div className="min-w-0 space-y-4">
          <p className="text-zinc-100">{scene.visual}</p>
          <div className="grid gap-2 text-sm text-zinc-400 sm:grid-cols-2">
            {scene.camera && (
              <p className="flex gap-2">
                <Camera className="mt-0.5 size-4 shrink-0 text-zinc-500" /> {scene.camera}
              </p>
            )}
            {scene.motion && (
              <p className="flex gap-2">
                <Move className="mt-0.5 size-4 shrink-0 text-zinc-500" /> {scene.motion}
              </p>
            )}
          </div>
          <SoundChips sounds={scene.sounds} />
          {scene.dialogue.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-black/20 p-3">
              {scene.dialogue.map((d, i) => (
                <p key={i} className="flex gap-2 text-sm">
                  <MessageSquare className="mt-0.5 size-4 shrink-0 text-violet-400" />
                  <span>
                    <span className="font-medium text-violet-200">{d.speaker}:</span> <span className="text-zinc-200">{d.line}</span>
                  </span>
                </p>
              ))}
              {scene.voiceUrl && (
                <audio src={scene.voiceUrl} controls preload="none" className="mt-2 h-9 w-full" aria-label={`AI voice for scene ${scene.number}`} />
              )}
            </div>
          )}
          <div className="grid gap-3 xl:grid-cols-2">
            <PromptBox label="Image prompt (first frame)" text={scene.imagePrompt} />
            <PromptBox label="Video prompt (Kling / Dreamina)" text={scene.videoPrompt} />
          </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function PromptBox({ label, text }: { label: string; text: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</p>
        <CopyButton text={text} />
      </div>
      <p className="line-clamp-4 font-mono text-xs leading-relaxed text-zinc-400 hover:line-clamp-none">{text}</p>
    </div>
  );
}

function SceneEditor({ projectId, scene, onSaved }: { projectId: string; scene: SceneView; onSaved: () => void }) {
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof updateScene>>, formData: FormData) => {
    const result = await updateScene(prev, formData);
    if (result?.ok) onSaved();
    return result;
  }, undefined);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="sceneId" value={scene.id} />
      <AiFillButton targetId={`visual-${scene.id}`} kind="scene-visual" projectId={projectId} sceneId={scene.id} className="float-right" />
      <Field label="What we see (English)">
        <textarea id={`visual-${scene.id}`} name="visual" rows={3} defaultValue={scene.visual} className={inputClass} required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_120px]">
        <Field label="Place">
          <input name="place" defaultValue={scene.place} className={inputClass} placeholder="e.g. Aloo's kitchen, night" maxLength={200} />
        </Field>
        <Field label="Camera">
          <input name="camera" defaultValue={scene.camera} className={inputClass} />
        </Field>
        <Field label="Motion">
          <input name="motion" defaultValue={scene.motion} className={inputClass} />
        </Field>
        <Field label="Seconds">
          <input name="durationSec" type="number" min={1} max={10} step={0.1} defaultValue={scene.durationSec} className={inputClass} />
        </Field>
      </div>
      <AiFillButton targetId={`dialogue-${scene.id}`} kind="scene-dialogue" projectId={projectId} sceneId={scene.id} className="float-right" />
      <Field label='Dialogue, one line each as "Speaker: line"'>
        <textarea
          id={`dialogue-${scene.id}`}
          name="dialogue"
          rows={3}
          defaultValue={scene.dialogue.map((d) => `${d.speaker}: ${d.line}`).join("\n")}
          className={inputClass}
        />
      </Field>
      <div>
        <span className="mb-1.5 block text-xs font-medium text-zinc-400">Sound effects</span>
        <SoundPicker sounds={scene.sounds} durationSec={scene.durationSec} />
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          Save scene
        </button>
        {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-zinc-400">{label}</span>
      {children}
    </label>
  );
}
