import "server-only";
import { isValidObjectId } from "mongoose";
import { getCurrentUser } from "../auth";
import type { AspectRatio } from "../constants";
import { connectDB } from "../db";
import type { VoiceModeName } from "../editor/timeline";
import type { EditSettings, TimedLine, Transition } from "../editor/types";
import { Project } from "../models/Project";
import { renderIssues } from "../render/readiness";
import { editSettings, STALE_RENDER_MS } from "../render/render";
import { cleanSounds, type SceneSound } from "../sfx/sounds";

export type EditorScene = {
  id: string;
  number: number;
  durationSec: number;
  trimStart: number;
  transition: Transition;
  visual: string;
  dialogue: { speaker: string; line: string }[];
  keyframeUrl: string | null;
  clipUrl: string | null;
  clipDuration: number | null;
  clipHasAudio: boolean;
  voiceUrl: string | null;
  voiceDuration: number | null;
  voiceLines: TimedLine[];
  sounds: SceneSound[]; // sound effects, played in the preview as in the render
};

export type EditorData = {
  projectId: string;
  title: string;
  aspectRatio: AspectRatio;
  mode: VoiceModeName;
  scenes: EditorScene[];
  recordingUrl: string | null;
  recordingDuration: number | null;
  transcript: TimedLine[] | null;
  musicUrl: string | null;
  musicVolume: number;
  captionsEnabled: boolean;
  edit: EditSettings;
  render: { status: "idle" | "running" | "done" | "failed"; step: string; progress: number; error: string | null; videoUrl: string | null };
  issues: string[];
};

/** Everything the editor needs, scoped to the signed-in user. Null if there is no project or script yet. */
export async function getEditorData(id: string): Promise<EditorData | null> {
  if (!isValidObjectId(id)) return null;
  const user = await getCurrentUser();
  await connectDB();
  const p = await Project.findOne({ _id: id, userId: user.id }).lean();
  if (!p?.script) return null;

  const media = (kind: string, file: string) => `/api/projects/${id}/media/${kind}/${file}`;
  const mode = (p.voice?.mode ?? "tts") as VoiceModeName;
  const transcriptFresh = p.voice?.transcriptFile && p.voice.transcriptFile === p.voice.recordingFile;
  const r = p.render;
  const stale = r?.status === "running" && r.startedAt && Date.now() - new Date(r.startedAt).getTime() > STALE_RENDER_MS;

  return {
    projectId: id,
    title: p.title,
    aspectRatio: (p.aspectRatio ?? "9:16") as AspectRatio,
    mode,
    scenes: p.script.scenes.map((s, i) => ({
      id: String(s._id),
      number: i + 1,
      durationSec: s.durationSec || 5,
      trimStart: s.trimStart ?? 0,
      transition: (s.transition ?? "cut") as Transition,
      visual: s.visual,
      dialogue: (s.dialogue ?? []).map((d) => ({ speaker: d.speaker, line: d.line })),
      keyframeUrl: s.keyframeFile ? `/api/projects/${id}/keyframes/${s.keyframeFile}` : null,
      clipUrl: s.clipFile ? media("clips", s.clipFile) : null,
      clipDuration: s.clipDuration ?? null,
      clipHasAudio: !!s.clipHasAudio,
      voiceUrl: s.voiceFile ? media("voice", s.voiceFile) : null,
      voiceDuration: s.voiceFile ? (s.voiceDuration ?? null) : null,
      voiceLines: s.voiceFile ? (s.voiceLines ?? []).map((l) => ({ text: l.text, start: l.start, end: l.end })) : [],
      sounds: cleanSounds(s.sounds, s.durationSec ?? 5),
    })),
    recordingUrl: p.voice?.recordingFile ? media("recording", p.voice.recordingFile) : null,
    recordingDuration: p.voice?.recordingDuration ?? null,
    transcript: transcriptFresh ? (p.voice?.transcript ?? []).map((l) => ({ text: l.text, start: l.start, end: l.end })) : null,
    musicUrl: p.finish?.musicFile ? media("music", p.finish.musicFile) : null,
    musicVolume: p.finish?.musicVolume ?? 15,
    captionsEnabled: p.finish?.captions !== false,
    edit: editSettings(p.edit),
    render: {
      status: stale ? "failed" : (r?.status ?? "idle"),
      step: r?.step ?? "",
      progress: r?.progress ?? 0,
      error: stale ? "The render stopped (the server may have restarted). Please render again." : (r?.error ?? null),
      videoUrl: r?.file ? media("renders", r.file) : null,
    },
    issues: renderIssues(p.script.scenes, p.voice).map((i) => (i.sceneNumber ? `Scene ${i.sceneNumber} ${i.message}` : i.message)),
  };
}
