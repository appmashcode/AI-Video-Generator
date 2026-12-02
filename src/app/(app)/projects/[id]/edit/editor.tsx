"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Film, Loader2, Pause, Play, Redo2, SkipBack, Undo2, X } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";
import type { EditorData } from "@/lib/data/editor";
import { autoCaptions, computeSegments, totalLength } from "@/lib/editor/timeline";
import { saveEdit } from "../../edit-actions";
import { RenderPanel } from "../render-panel";
import { Inspector } from "./inspector";
import { Preview } from "./preview";
import { TimelineView } from "./timeline-view";
import { formatTime, toTimeline, type EditorState, type Selection, type Update } from "./editor-state";
import { useHistory } from "./use-history";

type SaveStatus = "saved" | "saving" | "error";

export function Editor({ data }: { data: EditorData }) {
  const history = useHistory<EditorState>({
    scenes: data.scenes,
    captionsEnabled: data.captionsEnabled,
    musicVolume: data.musicVolume,
    edit: data.edit,
  });
  const state = history.state;
  const update: Update = history.update;

  // ---- derived timeline ----
  const timelineScenes = useMemo(() => state.scenes.map(toTimeline), [state.scenes]);
  const segments = useMemo(() => computeSegments(timelineScenes, data.mode), [timelineScenes, data.mode]);
  const total = useMemo(
    () => totalLength(segments, data.mode === "recording" ? data.recordingDuration : null),
    [segments, data.mode, data.recordingDuration],
  );
  const captionLines = useMemo(
    () => state.edit.captionItems ?? autoCaptions(timelineScenes, segments, data.mode, data.transcript),
    [state.edit.captionItems, timelineScenes, segments, data.mode, data.transcript],
  );

  // ---- playback clock ----
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const clock = useRef<{ startedAt: number; from: number } | null>(null);

  useEffect(() => {
    if (!playing) return;
    clock.current = { startedAt: performance.now(), from: time >= total - 0.05 ? 0 : time };
    let frame = 0;
    const tick = () => {
      const c = clock.current!;
      const t = c.from + (performance.now() - c.startedAt) / 1000;
      if (t >= total) {
        setTime(total);
        setPlaying(false);
        return;
      }
      setTime(t);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Restart the clock only when play state changes; seeking while playing resets it via seek().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const seek = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(total, t));
      setTime(clamped);
      if (clock.current) clock.current = { startedAt: performance.now(), from: clamped };
    },
    [total],
  );
  const togglePlay = useCallback(() => setPlaying((p) => !p), []);

  // ---- selection ----
  const [selection, setSelection] = useState<Selection>(null);

  // ---- autosave ----
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const pending = useRef<Promise<unknown> | null>(null);
  const toPayload = useCallback(
    (s: EditorState) =>
      JSON.stringify({
        projectId: data.projectId,
        scenes: s.scenes.map((sc) => ({ id: sc.id, durationSec: sc.durationSec, trimStart: sc.trimStart, transition: sc.transition })),
        captionsEnabled: s.captionsEnabled,
        musicVolume: s.musicVolume,
        edit: s.edit,
      }),
    [data.projectId],
  );
  // What the server has: only save when the state really differs (not on mount, not after undo back to it).
  const lastSaved = useRef<string | null>(null);
  lastSaved.current ??= toPayload(state);

  const saveNow = useCallback(
    async (s: EditorState) => {
      const payload = toPayload(s);
      if (payload === lastSaved.current) {
        setSaveStatus("saved");
        return;
      }
      setSaveStatus("saving");
      const p = saveEdit(payload);
      pending.current = p;
      const result = await p;
      if (pending.current !== p) return; // a newer save is on its way
      if (result.ok) {
        lastSaved.current = payload;
        setSaveStatus("saved");
        setSaveError(null);
      } else {
        setSaveStatus("error");
        setSaveError(result.error);
      }
    },
    [toPayload],
  );

  useEffect(() => {
    if (toPayload(state) === lastSaved.current) {
      setSaveStatus("saved"); // e.g. undo then redo back to what is already saved
      return;
    }
    setSaveStatus("saving");
    const timer = setTimeout(() => saveNow(state), 800);
    return () => clearTimeout(timer);
  }, [state, saveNow, toPayload]);

  // ---- keyboard shortcuts ----
  const removeSelected = useCallback(() => {
    if (selection?.kind === "text") {
      update((s) => ({ ...s, edit: { ...s.edit, texts: s.edit.texts.filter((t) => t.id !== selection.id) } }));
      setSelection(null);
    } else if (selection?.kind === "caption") {
      update((s) => {
        const items = [...(s.edit.captionItems ?? captionLines)];
        items.splice(selection.index, 1);
        return { ...s, edit: { ...s.edit, captionItems: items } };
      });
      setSelection(null);
    }
  }, [selection, update, captionLines]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        if (e.shiftKey) history.redo();
        else history.undo();
      } else if (mod && e.key.toLowerCase() === "y" && !typing) {
        e.preventDefault();
        history.redo();
      } else if (e.code === "Space" && !typing) {
        e.preventDefault();
        togglePlay();
      } else if ((e.key === "Delete" || e.key === "Backspace") && !typing) {
        removeSelected();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [history, togglePlay, removeSelected]);

  // ---- export ----
  const [exportOpen, setExportOpen] = useState(false);
  const openExport = async () => {
    setPlaying(false);
    await saveNow(state); // make sure the render sees the latest edits (no-op if nothing changed)
    setExportOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/projects/${data.projectId}`} className={cn(buttonClass.ghost, "-ml-3")}>
          <ArrowLeft className="size-4" /> Project
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-white">{data.title}</h1>
        <div className="flex items-center gap-1">
          <button type="button" onClick={history.undo} disabled={!history.canUndo} title="Undo (Ctrl+Z)" className={cn(buttonClass.ghost, "disabled:opacity-30")}>
            <Undo2 className="size-4" />
          </button>
          <button type="button" onClick={history.redo} disabled={!history.canRedo} title="Redo (Ctrl+Y)" className={cn(buttonClass.ghost, "disabled:opacity-30")}>
            <Redo2 className="size-4" />
          </button>
        </div>
        <span className={cn("flex items-center gap-1.5 text-xs", saveStatus === "error" ? "text-red-300" : "text-zinc-500")} title={saveError ?? undefined}>
          {saveStatus === "saving" && <Loader2 className="size-3.5 animate-spin" />}
          {saveStatus === "saved" && <Check className="size-3.5" />}
          {saveStatus === "saving" ? "Saving..." : saveStatus === "saved" ? "Saved" : `Not saved: ${saveError}`}
        </span>
        <button type="button" onClick={openExport} className={buttonClass.primary}>
          <Film className="size-4" /> Export
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-3">
          <Preview
            data={data}
            state={state}
            segments={segments}
            captionLines={captionLines}
            time={time}
            playing={playing}
          />
          <div className="flex items-center justify-center gap-3">
            <button type="button" onClick={() => seek(0)} title="Back to start" className={buttonClass.ghost}>
              <SkipBack className="size-4" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              title="Play / pause (Space)"
              className="grid size-11 place-items-center rounded-full bg-white text-black transition hover:bg-zinc-200"
            >
              {playing ? <Pause className="size-5" /> : <Play className="ml-0.5 size-5" />}
            </button>
            <span className="w-36 whitespace-nowrap font-mono text-sm text-zinc-400">
              {formatTime(time)} / {formatTime(total)}
            </span>
          </div>
        </div>

        <Inspector
          data={data}
          state={state}
          update={update}
          selection={selection}
          setSelection={setSelection}
          segments={segments}
          captionLines={captionLines}
          total={total}
          time={time}
        />
      </div>

      <TimelineView
        data={data}
        state={state}
        update={update}
        segments={segments}
        captionLines={captionLines}
        total={total}
        time={time}
        seek={seek}
        selection={selection}
        setSelection={setSelection}
      />

      <p className="text-center text-xs text-zinc-600">
        Space: play/pause · Ctrl+Z / Ctrl+Y: undo/redo · Delete: remove the selected text or caption · Drag scenes to reorder
      </p>

      {exportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setExportOpen(false)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Export video</h2>
              <button type="button" onClick={() => setExportOpen(false)} className={buttonClass.ghost}>
                <X className="size-4" />
              </button>
            </div>
            <RenderPanel projectId={data.projectId} render={data.render} issues={data.issues} />
          </div>
        </div>
      )}
    </div>
  );
}
