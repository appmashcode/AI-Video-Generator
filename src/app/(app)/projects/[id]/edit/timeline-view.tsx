"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Clapperboard, Film, MessageSquare, Mic, Music, Type } from "lucide-react";
import { cn } from "@/components/ui";
import type { EditorData } from "@/lib/data/editor";
import type { Segment } from "@/lib/editor/timeline";
import { VOICE_DELAY, type TimedLine } from "@/lib/editor/types";
import type { EditorState, Selection, Update } from "./editor-state";

const LABEL_W = 92;
const TICK_STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60];

type Props = {
  data: EditorData;
  state: EditorState;
  update: Update;
  segments: Segment[];
  captionLines: TimedLine[];
  total: number;
  time: number;
  seek: (t: number) => void;
  selection: Selection;
  setSelection: (s: Selection) => void;
};

export function TimelineView({ data, state, update, segments, captionLines, total, time, seek, selection, setSelection }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const span = Math.max(total, 1);
  const pps = width > 0 ? width / span : 0; // pixels per second
  const x = (t: number) => t * pps;
  const step = TICK_STEPS.find((s) => s * pps >= 56) ?? 60;

  // Click or drag on the ruler / empty track space to move the playhead.
  const scrub = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pps || !area.current) return;
    const left = area.current.getBoundingClientRect().left;
    const move = (clientX: number) => seek((clientX - left) / pps);
    move(e.clientX);
    const onMove = (ev: PointerEvent) => move(ev.clientX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  /** Drag a block left/right to move it in time. `apply(delta)` returns the new state for a total shift. */
  const dragTime = (e: ReactPointerEvent, key: string, apply: (delta: number) => (s: EditorState) => EditorState) => {
    if (!pps) return;
    e.stopPropagation();
    const startX = e.clientX;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const delta = (ev.clientX - startX) / pps;
      if (!moved && Math.abs(ev.clientX - startX) < 3) return;
      moved = true;
      update(apply(Math.round(delta * 10) / 10), key);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Drag-and-drop reorder of scenes.
  const [dragging, setDragging] = useState<string | null>(null);
  const drop = (targetId: string, after: boolean) => {
    if (!dragging || dragging === targetId) return;
    update((s) => {
      const scenes = s.scenes.filter((sc) => sc.id !== dragging);
      const moving = s.scenes.find((sc) => sc.id === dragging)!;
      const at = scenes.findIndex((sc) => sc.id === targetId) + (after ? 1 : 0);
      scenes.splice(at, 0, moving);
      return { ...s, scenes };
    });
    setDragging(null);
  };

  const sceneById = new Map(state.scenes.map((s) => [s.id, s]));
  const editedCaptions = state.edit.captionItems !== null;
  const musicEnd = total;

  return (
    <div className="select-none rounded-2xl border border-white/10 bg-white/[0.02] p-3">
      {/* Ruler */}
      <div className="flex">
        <div style={{ width: LABEL_W }} className="shrink-0" />
        <div ref={area} className="relative h-6 flex-1 cursor-pointer border-b border-white/10" onPointerDown={scrub}>
          {pps > 0 &&
            Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => i * step).map((t) => (
              <div key={t} className="absolute top-0 h-full border-l border-white/15 pl-1 text-[10px] text-zinc-500" style={{ left: x(t) }}>
                {t % 1 === 0 ? `${t}s` : t.toFixed(1)}
              </div>
            ))}
        </div>
      </div>

      <div className="relative">
        <Track label="Video" icon={<Film className="size-3.5" />} onScrub={scrub} height={56}>
          {segments.map((seg, i) => {
            const scene = sceneById.get(seg.sceneId);
            if (!scene) return null;
            const selected = selection?.kind === "scene" && selection.id === scene.id;
            return (
              <div
                key={scene.id}
                draggable
                onDragStart={(e) => {
                  setDragging(scene.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", scene.id);
                }}
                onDragEnd={() => setDragging(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  drop(scene.id, e.clientX > rect.left + rect.width / 2);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  setSelection({ kind: "scene", id: scene.id });
                  seek(seg.start + 0.01);
                }}
                title={`Scene ${scene.number} · ${seg.duration.toFixed(1)}s · drag to reorder`}
                className={cn(
                  "absolute top-1 bottom-1 cursor-grab overflow-hidden rounded-md border bg-zinc-800 bg-cover bg-center active:cursor-grabbing",
                  selected ? "border-violet-400 ring-2 ring-violet-400/40" : "border-white/15",
                  dragging === scene.id && "opacity-40",
                )}
                style={{ left: x(seg.start) + 1, width: Math.max(4, x(seg.duration) - 2), backgroundImage: scene.keyframeUrl ? `url(${scene.keyframeUrl})` : undefined }}
              >
                <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 truncate bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                  {scene.clipUrl ? <Clapperboard className="size-3 shrink-0" /> : null}
                  {scene.number} · {seg.duration.toFixed(1)}s
                </span>
                {i > 0 && scene.transition !== "cut" && (
                  <span
                    className={cn(
                      "absolute left-0.5 top-0.5 rounded px-1 text-[9px] font-semibold",
                      scene.transition === "flash" ? "bg-white text-black" : "bg-black text-white",
                    )}
                  >
                    {scene.transition === "flash" ? "FLASH" : "FADE"}
                  </span>
                )}
              </div>
            );
          })}
        </Track>

        <Track label="Text" icon={<Type className="size-3.5" />} onScrub={scrub}>
          {state.edit.texts.map((t) => {
            const selected = selection?.kind === "text" && selection.id === t.id;
            return (
              <Block
                key={t.id}
                left={x(t.start)}
                width={x(t.end - t.start)}
                selected={selected}
                className="bg-sky-500/30 border-sky-400/50"
                title={`${t.text} · drag to move`}
                onPointerDown={(e) => {
                  setSelection({ kind: "text", id: t.id });
                  const base = { start: t.start, end: t.end }; // where it was when the drag began
                  dragTime(e, `move-text-${t.id}`, (delta) => (s) => {
                    const length = base.end - base.start;
                    const start = Math.max(0, Math.min(total - length, base.start + delta));
                    return { ...s, edit: { ...s.edit, texts: s.edit.texts.map((o) => (o.id === t.id ? { ...o, start, end: start + length } : o)) } };
                  });
                }}
              >
                {t.text || "Text"}
              </Block>
            );
          })}
        </Track>

        <Track label={editedCaptions ? "Captions*" : "Captions"} icon={<MessageSquare className="size-3.5" />} onScrub={scrub} dim={!state.captionsEnabled}>
          {captionLines.map((c, i) => {
            const selected = selection?.kind === "caption" && selection.index === i;
            return (
              <Block
                key={`${i}-${c.start}`}
                left={x(c.start)}
                width={x(c.end - c.start)}
                selected={selected}
                className="bg-amber-500/25 border-amber-400/40"
                title={`${c.text} · drag to move`}
                onPointerDown={(e) => {
                  setSelection({ kind: "caption", index: i });
                  const base = { start: c.start, end: c.end };
                  const snapshot = captionLines;
                  dragTime(e, `move-caption-${i}`, (delta) => (s) => {
                    const items = [...(s.edit.captionItems ?? snapshot)];
                    const length = base.end - base.start;
                    const start = Math.max(0, Math.min(total - length, base.start + delta));
                    items[i] = { ...items[i], start, end: start + length };
                    return { ...s, edit: { ...s.edit, captionItems: items } };
                  });
                }}
              >
                {c.text}
              </Block>
            );
          })}
        </Track>

        <Track label={data.mode === "recording" ? "Recording" : "Voice"} icon={<Mic className="size-3.5" />} onScrub={scrub}>
          {data.mode === "recording" && data.recordingDuration ? (
            <Bar left={0} width={x(data.recordingDuration)} className="bg-emerald-500/30" />
          ) : (
            segments.map((seg) => {
              const scene = sceneById.get(seg.sceneId);
              if (!scene) return null;
              if (data.mode === "tts" && scene.voiceDuration) {
                return <Bar key={scene.id} left={x(seg.start + VOICE_DELAY)} width={x(scene.voiceDuration)} className="bg-emerald-500/30" />;
              }
              if (data.mode === "clip" && scene.clipUrl && scene.clipHasAudio) {
                return <Bar key={scene.id} left={x(seg.start)} width={x(seg.duration)} className="bg-emerald-500/20" />;
              }
              return null;
            })
          )}
        </Track>

        <Track label="Music" icon={<Music className="size-3.5" />} onScrub={scrub}>
          {data.musicUrl && (
            <Block
              left={x(state.edit.musicStart)}
              width={x(Math.max(0.2, musicEnd - state.edit.musicStart))}
              className="bg-fuchsia-500/25 border-fuchsia-400/40"
              title="Music · drag to change where it starts"
              onPointerDown={(e) => {
                const base = state.edit.musicStart;
                dragTime(e, "move-music", (delta) => (s) => ({
                  ...s,
                  edit: { ...s.edit, musicStart: Math.max(0, Math.min(total - 1, Math.round((base + delta) * 10) / 10)) },
                }));
              }}
            >
              Music{state.edit.musicStart > 0 ? ` from ${state.edit.musicStart.toFixed(1)}s` : ""}
            </Block>
          )}
        </Track>

        {/* Playhead */}
        {pps > 0 && (
          <div className="pointer-events-none absolute top-0 bottom-0 w-px bg-red-500" style={{ left: LABEL_W + x(time) }}>
            <div className="-ml-1 size-2 rounded-full bg-red-500" />
          </div>
        )}
      </div>
    </div>
  );
}

function Track({
  label,
  icon,
  children,
  onScrub,
  height = 34,
  dim = false,
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
  onScrub: (e: ReactPointerEvent<HTMLDivElement>) => void;
  height?: number;
  dim?: boolean;
}) {
  return (
    <div className="flex border-b border-white/5" style={{ height }}>
      <div style={{ width: LABEL_W }} className="flex shrink-0 items-center gap-1.5 text-xs text-zinc-400">
        {icon}
        {label}
      </div>
      <div className={cn("relative flex-1", dim && "opacity-40")} onPointerDown={onScrub}>
        {children}
      </div>
    </div>
  );
}

function Block({
  left,
  width,
  children,
  className,
  selected,
  title,
  onPointerDown,
}: {
  left: number;
  width: number;
  children: ReactNode;
  className: string;
  selected?: boolean;
  title?: string;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      title={title}
      onPointerDown={onPointerDown}
      className={cn(
        "absolute top-1 bottom-1 cursor-ew-resize truncate rounded border px-1.5 text-[10px] leading-[24px] text-white",
        className,
        selected && "ring-2 ring-violet-400/60",
      )}
      style={{ left, width: Math.max(6, width) }}
    >
      {children}
    </div>
  );
}

function Bar({ left, width, className }: { left: number; width: number; className: string }) {
  return <div className={cn("absolute top-2 bottom-2 rounded", className)} style={{ left, width: Math.max(2, width) }} />;
}
