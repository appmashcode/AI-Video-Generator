"use client";

import { useActionState, useEffect, useState } from "react";
import { AudioLines, Loader2, Play, Plus, Square, Trash2, Volume2 } from "lucide-react";
import { buttonClass, cn, inputClass } from "@/components/ui";
import { MAX_SCENE_SOUNDS, SOUNDS, soundOf, type SceneSound, type SoundId } from "@/lib/sfx/sounds";
import { suggestSounds } from "../sound-actions";

// One player for the whole page, so starting a sound stops the one before it.
let player: HTMLAudioElement | null = null;
let playingId: string | null = null;
const listeners = new Set<(id: string | null) => void>();
function setPlaying(id: string | null) {
  playingId = id;
  listeners.forEach((l) => l(id));
}
function toggle(id: SoundId) {
  if (player) player.pause();
  if (playingId === id) return setPlaying(null);
  player = new Audio(`/api/sfx/${id}`);
  player.onended = () => setPlaying(null);
  player.onerror = () => setPlaying(null);
  void player.play().catch(() => setPlaying(null));
  setPlaying(id);
}
function usePlaying() {
  const [id, setId] = useState<string | null>(playingId);
  useEffect(() => {
    listeners.add(setId);
    return () => {
      listeners.delete(setId);
    };
  }, []);
  return id;
}

function PlayButton({ id, className }: { id: SoundId; className?: string }) {
  const playing = usePlaying() === id;
  return (
    <button
      type="button"
      onClick={() => toggle(id)}
      className={cn("grid size-6 shrink-0 place-items-center rounded-full transition hover:bg-white/10", className)}
      aria-label={playing ? `Stop ${soundOf(id)?.label}` : `Play ${soundOf(id)?.label}`}
      title={playing ? "Stop" : "Listen"}
    >
      {playing ? <Square className="size-3 fill-current" /> : <Play className="size-3 fill-current" />}
    </button>
  );
}

/** The scene's sound effects as small chips you can listen to. */
export function SoundChips({ sounds }: { sounds: SceneSound[] }) {
  if (!sounds.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
        <AudioLines className="size-3.5" /> Sounds
      </span>
      {sounds.map((s) => {
        const def = soundOf(s.sound);
        if (!def) return null;
        const ambient = def.kind === "ambient";
        return (
          <span
            key={s.sound}
            title={ambient ? "Plays under the whole scene" : `Plays once, ${s.at}s into the scene`}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border py-0.5 pl-1 pr-2.5 text-xs",
              ambient ? "border-cyan-400/25 bg-cyan-500/10 text-cyan-100" : "border-orange-400/25 bg-orange-500/10 text-orange-100",
            )}
          >
            <PlayButton id={s.sound} />
            {def.label}
            {!ambient && <span className="text-[11px] opacity-60">at {s.at}s</span>}
          </span>
        );
      })}
    </div>
  );
}

/** Edits the scene's sound effects; the list is sent with the scene form as JSON in "sounds". */
export function SoundPicker({ sounds, durationSec }: { sounds: SceneSound[]; durationSec: number }) {
  const [rows, setRows] = useState<SceneSound[]>(sounds);
  const used = new Set(rows.map((r) => r.sound));
  const next = SOUNDS.find((s) => !used.has(s.id));
  const update = (i: number, patch: Partial<SceneSound>) => setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-2">
      <input type="hidden" name="sounds" value={JSON.stringify(rows)} />
      {rows.map((row, i) => {
        const spot = soundOf(row.sound)?.kind === "spot";
        return (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <PlayButton id={row.sound} className="size-8 border border-white/10" />
            <select
              value={row.sound}
              onChange={(e) => update(i, { sound: e.target.value as SoundId })}
              className={cn(inputClass, "w-auto min-w-52 flex-1")}
              aria-label={`Sound ${i + 1}`}
            >
              {(["ambient", "spot"] as const).map((kind) => (
                <optgroup key={kind} label={kind === "ambient" ? "Under the whole scene" : "Once, at a moment"}>
                  {SOUNDS.filter((s) => s.kind === kind && (s.id === row.sound || !used.has(s.id))).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {spot ? (
              <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                at
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, durationSec - 0.5)}
                  step={0.1}
                  value={row.at}
                  onChange={(e) => update(i, { at: Number(e.target.value) || 0 })}
                  className={cn(inputClass, "w-20")}
                  aria-label={`When sound ${i + 1} plays (seconds)`}
                />
                s
              </label>
            ) : (
              <span className="w-[6.5rem] text-xs text-zinc-500">whole scene</span>
            )}
            <button type="button" onClick={() => setRows((list) => list.filter((_, j) => j !== i))} className={buttonClass.ghost} aria-label={`Remove sound ${i + 1}`}>
              <Trash2 className="size-4" />
            </button>
          </div>
        );
      })}
      {rows.length < MAX_SCENE_SOUNDS && next && (
        <button type="button" onClick={() => setRows((list) => [...list, { sound: next.id, at: 0 }])} className={buttonClass.secondary}>
          <Plus className="size-4" /> Add a sound
        </button>
      )}
      {!rows.length && <p className="text-xs text-zinc-500">No sound effects in this scene.</p>}
    </div>
  );
}

/** Lets the AI pick sound effects for every scene. */
export function AddSounds({ projectId, hasSounds }: { projectId: string; hasSounds: boolean }) {
  const [state, action, pending] = useActionState(suggestSounds, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="projectId" value={projectId} />
      <button type="submit" disabled={pending} className={hasSounds ? buttonClass.secondary : buttonClass.primary}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Volume2 className="size-4" />}
        {pending ? "Picking sounds..." : hasSounds ? "Redo sound effects" : "Add sound effects"}
      </button>
      {state?.ok && <span className="text-sm text-emerald-300">{state.ok}</span>}
      {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
    </form>
  );
}
