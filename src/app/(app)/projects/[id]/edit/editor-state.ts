// Editor state types and small helpers, kept apart from the component so Fast Refresh keeps working.
import type { EditorScene } from "@/lib/data/editor";
import type { TimelineScene } from "@/lib/editor/timeline";
import type { EditSettings } from "@/lib/editor/types";

export type EditorState = { scenes: EditorScene[]; captionsEnabled: boolean; musicVolume: number; edit: EditSettings };
export type Selection = { kind: "scene"; id: string } | { kind: "caption"; index: number } | { kind: "text"; id: string } | null;
export type Update = (fn: (s: EditorState) => EditorState, mergeKey?: string | null) => void;

export const toTimeline = (s: EditorScene): TimelineScene => ({
  id: s.id,
  durationSec: s.durationSec,
  trimStart: s.trimStart,
  transition: s.transition,
  voiceDuration: s.voiceDuration,
  voiceLines: s.voiceLines,
  dialogue: s.dialogue,
});

export const formatTime = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
};
