"use client";

import { useState, type ReactNode } from "react";
import { Plus, RotateCcw, Trash2, X } from "lucide-react";
import { AiFillButton } from "@/components/ai-fill-button";
import { buttonClass, cn, inputClass } from "@/components/ui";
import type { EditorData } from "@/lib/data/editor";
import { sceneLength, type Segment } from "@/lib/editor/timeline";
import {
  CAPTION_STYLES,
  MAX_SCENE_SEC,
  MIN_SCENE_SEC,
  OVERLAY_STYLES,
  POSITIONS,
  SIZES,
  TRANSITIONS,
  type TextOverlay,
  type TimedLine,
} from "@/lib/editor/types";
import { formatTime, type EditorState, type Selection, type Update } from "./editor-state";

type Props = {
  data: EditorData;
  state: EditorState;
  update: Update;
  selection: Selection;
  setSelection: (s: Selection) => void;
  segments: Segment[];
  captionLines: TimedLine[];
  total: number;
  time: number;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function Inspector(props: Props) {
  const { selection, setSelection } = props;
  const [tab, setTab] = useState<"captions" | "text" | "audio">("captions");

  let body: ReactNode;
  let title = "";
  if (selection?.kind === "scene") {
    title = "Scene";
    body = <ScenePanel {...props} id={selection.id} />;
  } else if (selection?.kind === "caption") {
    title = "Caption";
    body = <CaptionPanel {...props} index={selection.index} />;
  } else if (selection?.kind === "text") {
    title = "Text";
    body = <TextPanel {...props} id={selection.id} />;
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      {selection ? (
        <>
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-medium text-white">{title}</p>
            <button type="button" onClick={() => setSelection(null)} className={buttonClass.ghost} title="Close">
              <X className="size-4" />
            </button>
          </div>
          {body}
        </>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-black/30 p-1">
            {(["captions", "text", "audio"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={cn("rounded-md py-1.5 text-xs font-medium capitalize transition", tab === t ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white")}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === "captions" && <CaptionsTab {...props} />}
          {tab === "text" && <TextTab {...props} />}
          {tab === "audio" && <AudioTab {...props} />}
        </>
      )}
    </div>
  );
}

// ---------- small building blocks ----------

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-baseline justify-between text-xs font-medium text-zinc-400">
        {label}
        {hint && <span className="font-normal text-zinc-500">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function Range({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-violet-500" />
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-1 rounded-lg bg-black/30 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn("rounded-md px-1 py-1.5 text-xs transition", value === o.value ? "bg-violet-500/30 text-white" : "text-zinc-400 hover:text-white")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SecondsInput({ value, onChange, max }: { value: number; onChange: (v: number) => void; max: number }) {
  return (
    <input
      type="number"
      step={0.1}
      min={0}
      max={max}
      value={round1(value)}
      onChange={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v)) onChange(Math.max(0, Math.min(max, v)));
      }}
      className={inputClass}
    />
  );
}

// ---------- selection panels ----------

function ScenePanel({ data, state, update, segments, id }: Props & { id: string }) {
  const index = state.scenes.findIndex((s) => s.id === id);
  const scene = state.scenes[index];
  if (!scene) return <p className="text-sm text-zinc-500">This scene no longer exists.</p>;
  const seg = segments[index];
  const set = (patch: Partial<typeof scene>, key: string) =>
    update((s) => ({ ...s, scenes: s.scenes.map((sc) => (sc.id === id ? { ...sc, ...patch } : sc)) }), key);

  const clipLeft = scene.clipDuration ? Math.max(MIN_SCENE_SEC, scene.clipDuration - scene.trimStart) : MAX_SCENE_SEC;
  const maxLength = Math.min(MAX_SCENE_SEC, Math.max(MIN_SCENE_SEC, clipLeft));
  const effective = sceneLength(scene, data.mode);

  return (
    <div className="space-y-5">
      <div className="flex gap-3">
        <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-zinc-800 bg-cover bg-center" style={{ backgroundImage: scene.keyframeUrl ? `url(${scene.keyframeUrl})` : undefined }} />
        <div className="min-w-0 text-xs text-zinc-400">
          <p className="font-medium text-zinc-200">Scene {scene.number}</p>
          <p className="line-clamp-3">{scene.visual}</p>
        </div>
      </div>

      {scene.clipUrl && scene.clipDuration ? (
        <Field label="Start inside the clip" hint={`${round1(scene.trimStart)}s of ${round1(scene.clipDuration)}s`}>
          <Range
            value={scene.trimStart}
            min={0}
            max={Math.max(0, round1(scene.clipDuration - MIN_SCENE_SEC))}
            step={0.1}
            onChange={(v) => set({ trimStart: v, durationSec: Math.min(scene.durationSec, Math.max(MIN_SCENE_SEC, scene.clipDuration! - v)) }, `trim-${id}`)}
          />
        </Field>
      ) : (
        <p className="text-xs text-zinc-500">{scene.clipUrl ? "Clip length unknown." : "No clip: the keyframe plays with a slow zoom."}</p>
      )}

      <Field label="Length" hint={`${round1(scene.durationSec)}s`}>
        <Range value={scene.durationSec} min={MIN_SCENE_SEC} max={maxLength} step={0.1} onChange={(v) => set({ durationSec: v }, `len-${id}`)} />
      </Field>
      {effective > scene.durationSec + 0.05 && (
        <p className="-mt-3 text-xs text-amber-300">Plays for {effective.toFixed(1)}s so the AI voice is not cut off.</p>
      )}

      <Field label="Transition into this scene">
        {index === 0 ? (
          <p className="text-xs text-zinc-500">The first scene starts the video.</p>
        ) : (
          <Segmented value={scene.transition} options={TRANSITIONS} onChange={(v) => set({ transition: v }, `tr-${id}`)} />
        )}
      </Field>

      <p className="text-xs text-zinc-500">
        Starts at {formatTime(seg?.start ?? 0)}. Drag scenes on the timeline to change their order.
      </p>
    </div>
  );
}

/** Editing a caption turns automatic captions into an editable list first. */
function editCaptions(update: Update, captionLines: TimedLine[], fn: (items: TimedLine[]) => TimedLine[], key: string | null = null) {
  update((s) => ({ ...s, edit: { ...s.edit, captionItems: fn([...(s.edit.captionItems ?? captionLines)]) } }), key);
}

function CaptionPanel({ update, captionLines, total, index, setSelection }: Props & { index: number }) {
  const c = captionLines[index];
  if (!c) return <p className="text-sm text-zinc-500">This caption no longer exists.</p>;
  const set = (patch: Partial<TimedLine>, key: string) =>
    editCaptions(update, captionLines, (items) => items.map((it, i) => (i === index ? { ...it, ...patch } : it)), key);

  return (
    <div className="space-y-4">
      <Field label="Text">
        <textarea rows={3} value={c.text} onChange={(e) => set({ text: e.target.value }, `cap-text-${index}`)} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start (s)">
          <SecondsInput value={c.start} max={total} onChange={(v) => set({ start: Math.min(v, c.end - 0.1) }, `cap-start-${index}`)} />
        </Field>
        <Field label="End (s)">
          <SecondsInput value={c.end} max={total} onChange={(v) => set({ end: Math.max(v, c.start + 0.1) }, `cap-end-${index}`)} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonClass.secondary}
          onClick={() =>
            editCaptions(update, captionLines, (items) => {
              const start = Math.min(total - 0.5, c.end + 0.05);
              items.splice(index + 1, 0, { text: "New caption", start, end: Math.min(total, start + 1.5) });
              return items;
            })
          }
        >
          <Plus className="size-4" /> Add after
        </button>
        <button
          type="button"
          className={buttonClass.danger}
          onClick={() => {
            editCaptions(update, captionLines, (items) => items.filter((_, i) => i !== index));
            setSelection(null);
          }}
        >
          <Trash2 className="size-4" /> Delete
        </button>
      </div>
      <p className="text-xs text-zinc-500">Long captions are split into short cards automatically when shown.</p>
    </div>
  );
}

function TextPanel({ data, state, update, total, id, setSelection }: Props & { id: string }) {
  const t = state.edit.texts.find((o) => o.id === id);
  if (!t) return <p className="text-sm text-zinc-500">This text no longer exists.</p>;
  const set = (patch: Partial<TextOverlay>, key: string | null = null) =>
    update((s) => ({ ...s, edit: { ...s.edit, texts: s.edit.texts.map((o) => (o.id === id ? { ...o, ...patch } : o)) } }), key);

  return (
    <div className="space-y-4">
      <AiFillButton targetId={`overlay-${id}`} kind="overlay-hook" projectId={data.projectId} className="float-right" />
      <Field label="Text">
        <textarea id={`overlay-${id}`} rows={2} maxLength={200} value={t.text} onChange={(e) => set({ text: e.target.value }, `text-${id}`)} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start (s)">
          <SecondsInput value={t.start} max={total} onChange={(v) => set({ start: Math.min(v, t.end - 0.1) }, `text-start-${id}`)} />
        </Field>
        <Field label="End (s)">
          <SecondsInput value={t.end} max={total} onChange={(v) => set({ end: Math.max(v, t.start + 0.1) }, `text-end-${id}`)} />
        </Field>
      </div>
      <Field label="Position">
        <Segmented value={t.position} options={POSITIONS} onChange={(v) => set({ position: v })} />
      </Field>
      <Field label="Style">
        <Segmented value={t.style} options={OVERLAY_STYLES} onChange={(v) => set({ style: v })} />
      </Field>
      <Field label="Size">
        <Segmented value={t.size} options={SIZES} onChange={(v) => set({ size: v })} />
      </Field>
      <button
        type="button"
        className={buttonClass.danger}
        onClick={() => {
          update((s) => ({ ...s, edit: { ...s.edit, texts: s.edit.texts.filter((o) => o.id !== id) } }));
          setSelection(null);
        }}
      >
        <Trash2 className="size-4" /> Delete text
      </button>
    </div>
  );
}

// ---------- tabs ----------

function CaptionsTab({ state, update, captionLines }: Props) {
  const edited = state.edit.captionItems !== null;
  const setEdit = (patch: Partial<EditorState["edit"]>) => update((s) => ({ ...s, edit: { ...s.edit, ...patch } }));
  return (
    <div className="space-y-4">
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={state.captionsEnabled}
          onChange={(e) => update((s) => ({ ...s, captionsEnabled: e.target.checked }))}
          className="size-4 accent-violet-500"
        />
        <span className="text-sm text-white">Show captions</span>
      </label>
      <Field label="Style">
        <div className="space-y-1.5">
          {CAPTION_STYLES.map((cs) => (
            <button
              key={cs.value}
              type="button"
              onClick={() => setEdit({ captionStyle: cs.value })}
              className={cn(
                "w-full rounded-lg border px-3 py-2 text-left transition",
                state.edit.captionStyle === cs.value ? "border-violet-500/60 bg-violet-500/15" : "border-white/10 hover:border-white/20",
              )}
            >
              <span className="block text-sm text-white">{cs.label}</span>
              <span className="block text-xs text-zinc-500">{cs.help}</span>
            </button>
          ))}
        </div>
      </Field>
      <Field label="Position">
        <Segmented value={state.edit.captionPosition} options={POSITIONS} onChange={(v) => setEdit({ captionPosition: v })} />
      </Field>
      <Field label="Size">
        <Segmented value={state.edit.captionSize} options={SIZES} onChange={(v) => setEdit({ captionSize: v })} />
      </Field>
      <Field label="Timing" hint="move every caption">
        <div className="flex gap-2">
          {[-0.2, -0.1, 0.1, 0.2].map((d) => (
            <button
              key={d}
              type="button"
              className={cn(buttonClass.secondary, "flex-1 px-1 py-1.5 text-xs")}
              onClick={() => editCaptions(update, captionLines, (items) => items.map((c) => ({ ...c, start: Math.max(0, c.start + d), end: Math.max(0.1, c.end + d) })))}
            >
              {d > 0 ? "+" : ""}
              {d}s
            </button>
          ))}
        </div>
      </Field>
      <div className="rounded-lg border border-white/10 p-3 text-xs text-zinc-400">
        {edited ? (
          <>
            <p>You edited the captions, so they no longer follow changes to the voice or scene order automatically.</p>
            <button type="button" className={cn(buttonClass.ghost, "mt-2 -ml-2 text-xs")} onClick={() => setEdit({ captionItems: null })}>
              <RotateCcw className="size-3.5" /> Back to automatic captions
            </button>
          </>
        ) : (
          <p>Captions follow the voice automatically. Click one on the timeline to edit its text or timing.</p>
        )}
      </div>
    </div>
  );
}

function TextTab({ state, update, time, total, setSelection }: Props) {
  const add = () => {
    const id = Math.random().toString(36).slice(2, 10);
    const start = Math.min(time, Math.max(0, total - 1));
    update((s) => ({
      ...s,
      edit: {
        ...s.edit,
        texts: [...s.edit.texts, { id, text: "Your text", start: round1(start), end: round1(Math.min(total, start + 3)), position: "top", style: "bold", size: "M" }],
      },
    }));
    setSelection({ kind: "text", id });
  };
  return (
    <div className="space-y-4">
      <button type="button" onClick={add} className={cn(buttonClass.primary, "w-full")}>
        <Plus className="size-4" /> Add text at {formatTime(time)}
      </button>
      {state.edit.texts.length ? (
        <ul className="space-y-1.5">
          {state.edit.texts.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => setSelection({ kind: "text", id: t.id })}
                className="w-full rounded-lg border border-white/10 px-3 py-2 text-left text-sm text-zinc-200 hover:border-white/20"
              >
                <span className="block truncate">{t.text || "Text"}</span>
                <span className="text-xs text-zinc-500">
                  {formatTime(t.start)} to {formatTime(t.end)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-zinc-500">Add a hook at the start, like &quot;Wait for the end 😂&quot;, or a label for any moment.</p>
      )}
    </div>
  );
}

function AudioTab({ data, state, update, total }: Props) {
  const setEdit = (patch: Partial<EditorState["edit"]>, key: string) => update((s) => ({ ...s, edit: { ...s.edit, ...patch } }), key);
  const voiceLabel = data.mode === "recording" ? "Recording volume" : data.mode === "tts" ? "AI voice volume" : null;
  return (
    <div className="space-y-5">
      {voiceLabel && (
        <Field label={voiceLabel} hint={`${state.edit.voiceVolume}%`}>
          <Range value={state.edit.voiceVolume} min={0} max={200} step={5} onChange={(v) => setEdit({ voiceVolume: v }, "vol-voice")} />
        </Field>
      )}
      {data.mode !== "recording" && (
        <Field label={data.mode === "clip" ? "Clip sound volume" : "Clip sound (ambience) volume"} hint={`${state.edit.clipVolume}%`}>
          <Range value={state.edit.clipVolume} min={0} max={200} step={5} onChange={(v) => setEdit({ clipVolume: v }, "vol-clip")} />
        </Field>
      )}
      <Field label="Sound effects volume" hint={state.edit.sfxVolume ? `${state.edit.sfxVolume}%` : "Off"}>
        <Range value={state.edit.sfxVolume} min={0} max={200} step={5} onChange={(v) => setEdit({ sfxVolume: v }, "vol-sfx")} />
      </Field>
      {data.musicUrl ? (
        <>
          <Field label="Music volume" hint={`${state.musicVolume}%`}>
            <Range value={state.musicVolume} min={0} max={60} step={5} onChange={(v) => update((s) => ({ ...s, musicVolume: v }), "vol-music")} />
          </Field>
          <Field label="Music starts at" hint={`${round1(state.edit.musicStart)}s`}>
            <Range value={state.edit.musicStart} min={0} max={Math.max(0, round1(total - 1))} step={0.1} onChange={(v) => setEdit({ musicStart: v }, "music-start")} />
          </Field>
          <div className="flex gap-4 text-sm text-zinc-200">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={state.edit.musicFadeIn} onChange={(e) => setEdit({ musicFadeIn: e.target.checked }, "fade-in")} className="size-4 accent-violet-500" />
              Fade in
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={state.edit.musicFadeOut} onChange={(e) => setEdit({ musicFadeOut: e.target.checked }, "fade-out")} className="size-4 accent-violet-500" />
              Fade out
            </label>
          </div>
        </>
      ) : (
        <p className="text-xs text-zinc-500">No music yet. Upload it on the project page under Music and captions.</p>
      )}
      <p className="text-xs text-zinc-500">The preview can only play up to 100%; louder settings are applied in the exported video.</p>
    </div>
  );
}
