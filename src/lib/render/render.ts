import "server-only";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { transcribe } from "../ai/transcribe";
import type { AspectRatio, Language } from "../constants";
import { connectDB } from "../db";
import { autoCaptions, computeSegments, totalLength, type TimelineScene } from "../editor/timeline";
import { DEFAULT_EDIT, TRANSITION_SEC, VOICE_DELAY, type EditSettings, type TimedLine, type Transition } from "../editor/types";
import { ffmpeg, probe } from "../media/ffmpeg";
import { Project, type RenderState, type SceneDoc } from "../models/Project";
import { keyframeKey } from "../script/keyframes";
import { soundFile } from "../sfx/library";
import { cleanSounds, soundOf } from "../sfx/sounds";
import { removeFile } from "../storage";
import { voiceKey } from "../voice/scene-voices";
import { toAss } from "./captions";
import { renderIssues } from "./readiness";

export const projectFileKey = (projectId: string, kind: "clips" | "recording" | "music" | "renders", file: string) =>
  `projects/${projectId}/${kind}/${file}`;

const STORAGE = path.join(process.cwd(), "storage");
const abs = (key: string) => path.join(STORAGE, key);

export const RENDER_SIZE: Record<AspectRatio, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
};
const FPS = 30;
/** A render stuck in "running" for longer than this is treated as dead (e.g. the server restarted). */
export const STALE_RENDER_MS = 20 * 60_000;

type Mode = "clip" | "tts" | "recording";

async function setRender(projectId: string, patch: Partial<RenderState>) {
  const $set = Object.fromEntries(Object.entries(patch).map(([k, v]) => [`render.${k}`, v]));
  await Project.updateOne({ _id: projectId }, { $set });
}

/** Editor settings with defaults filled in. */
export function editSettings(saved: Partial<EditSettings> | undefined): EditSettings {
  return {
    ...DEFAULT_EDIT,
    ...Object.fromEntries(Object.entries(saved ?? {}).filter(([, v]) => v !== undefined && v !== null)),
    captionItems: saved?.captionItems?.length ? saved.captionItems : null,
    texts: saved?.texts ?? [],
  } as EditSettings;
}

/** The scene fields the shared timeline maths needs. */
export function toTimelineScene(s: SceneDoc): TimelineScene {
  return {
    id: String(s._id),
    durationSec: s.durationSec || 5,
    trimStart: s.trimStart ?? 0,
    transition: (s.transition ?? "cut") as Transition,
    voiceDuration: s.voiceFile ? (s.voiceDuration ?? null) : null,
    voiceLines: s.voiceFile ? (s.voiceLines ?? []).map((l) => ({ text: l.text, start: l.start, end: l.end })) : [],
    dialogue: (s.dialogue ?? []).map((d) => ({ speaker: d.speaker, line: d.line })),
  };
}

const x264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS)];
const aac = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"];
const vol = (percent: number) => (Math.max(0, Math.min(200, percent)) / 100).toFixed(2);
/** How many inputs an FFmpeg argument list has so far. */
const inputCount = (args: string[]) => args.filter((a) => a === "-i").length;

/** A dip to black (fade) or white (flash) at the start or end of a segment; no overlap, so timing never shifts. */
function dip(kind: Transition, at: "in" | "out", duration: number) {
  if (kind === "cut") return null;
  const color = kind === "flash" ? ":color=white" : "";
  const start = at === "in" ? 0 : Math.max(0, duration - TRANSITION_SEC);
  return `fade=t=${at}:st=${start.toFixed(3)}:d=${TRANSITION_SEC}${color}`;
}

/** Renders one scene to a normalized MP4 segment (same size, fps and audio format for every scene). */
async function renderSegment(opts: {
  work: string;
  index: number;
  projectId: string;
  scene: SceneDoc;
  duration: number;
  transitionIn: Transition;
  transitionOut: Transition;
  mode: Mode;
  edit: EditSettings;
  size: { width: number; height: number };
  /** Ambient sounds that carry on from the scene before / into the next one (no fade at that cut). */
  carryIn: Set<string>;
  carryOut: Set<string>;
}) {
  const { work, index, projectId, scene, duration, mode, edit, size } = opts;
  const { width: W, height: H } = size;
  const args: string[] = [];
  const filters: string[] = [];
  const dips = [dip(opts.transitionIn, "in", duration), dip(opts.transitionOut, "out", duration)].filter(Boolean);
  const finish = [...dips, "format=yuv420p"].join(",");

  // Video input 0: the uploaded clip from its trim point, or the keyframe with a slow zoom.
  if (scene.clipFile) {
    const trim = Math.max(0, scene.trimStart ?? 0);
    args.push("-ss", trim.toFixed(3), "-i", abs(projectFileKey(projectId, "clips", scene.clipFile)));
    const left = Math.max(0.1, (scene.clipDuration ?? duration) - trim);
    const hold = Math.max(0, duration - left); // freeze the last frame if the scene runs longer than the clip
    const cover = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
    filters.push(`[0:v]${cover},fps=${FPS}${hold > 0 ? `,tpad=stop_mode=clone:stop_duration=${hold.toFixed(3)}` : ""},${finish}[v]`);
  } else if (scene.keyframeFile) {
    args.push("-loop", "1", "-framerate", String(FPS), "-t", duration.toFixed(3), "-i", abs(keyframeKey(projectId, scene.keyframeFile)));
    const frames = Math.ceil(duration * FPS);
    filters.push(
      `[0:v]scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},` +
        `zoompan=z='min(1+0.12*on/${frames},1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS},setsar=1,${finish}[v]`,
    );
  } else {
    throw new Error(`Scene ${index + 1} has no clip or keyframe.`);
  }

  // Audio: the clip's sound, the AI voice on top of it, or silence.
  const clipAudio = scene.clipFile && scene.clipHasAudio;
  const clipVol = vol(edit.clipVolume * (mode === "clip" ? 1 : 0.25)); // under an AI voice the clip is ambience
  if (mode === "tts" && scene.voiceFile) {
    args.push("-i", abs(voiceKey(projectId, scene.voiceFile)));
    const delayMs = Math.round(VOICE_DELAY * 1000);
    const voice = `[1:a]volume=${vol(edit.voiceVolume)},adelay=${delayMs}:all=1`;
    if (clipAudio) filters.push(`[0:a]volume=${clipVol}[bg]`, `${voice}[vo]`, `[bg][vo]amix=inputs=2:duration=longest:normalize=0[mix]`);
    else filters.push(`${voice}[mix]`);
  } else if (clipAudio && mode !== "recording") {
    filters.push(`[0:a]volume=${clipVol}[mix]`);
  } else {
    args.push("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo");
    filters.push(`[${inputCount(args) - 1}:a]anull[mix]`);
  }
  // Pad the audio to exactly the scene's length. An endless apad with amix can stall FFmpeg 9 forever.
  const pad = `apad=whole_dur=${duration.toFixed(3)}`;
  // Sound effects: ambient ones loop under the whole scene (softer under speech), spot ones play once at their moment.
  const sounds = edit.sfxVolume > 0 ? cleanSounds(scene.sounds, duration) : [];
  if (sounds.length) {
    const speech = mode === "tts" ? !!scene.voiceFile : mode === "recording" || (scene.dialogue ?? []).length > 0;
    const labels: string[] = [];
    for (const [k, s] of sounds.entries()) {
      const file = await soundFile(s.sound);
      const ambient = soundOf(s.sound)?.kind === "ambient";
      const gain = vol(edit.sfxVolume * (ambient ? (speech ? 0.3 : 0.5) : 0.6));
      if (ambient) {
        // A finite loop (every ambient file is at least 8 s long): an endless input can stall FFmpeg at the end of a segment.
        args.push("-stream_loop", String(Math.ceil(duration / 8)), "-i", file);
        const chain = [`atrim=0:${duration.toFixed(3)}`, "asetpts=N/SR/TB", `volume=${gain}`];
        if (!opts.carryIn.has(s.sound)) chain.push("afade=t=in:d=0.4");
        if (!opts.carryOut.has(s.sound)) chain.push(`afade=t=out:st=${Math.max(0, duration - 0.5).toFixed(3)}:d=0.5`);
        filters.push(`[${inputCount(args) - 1}:a]aresample=48000,aformat=channel_layouts=stereo,${chain.join(",")}[sfx${k}]`);
      } else {
        args.push("-i", file);
        const delay = Math.round(s.at * 1000);
        filters.push(`[${inputCount(args) - 1}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${gain}${delay ? `,adelay=${delay}:all=1` : ""}[sfx${k}]`);
      }
      labels.push(`[sfx${k}]`);
    }
    filters.push(`[mix]aresample=48000,aformat=channel_layouts=stereo[base]`, `[base]${labels.join("")}amix=inputs=${labels.length + 1}:duration=longest:normalize=0[mixed]`);
    filters.push(`[mixed]${pad}[a]`);
  } else {
    filters.push(`[mix]aresample=48000,aformat=channel_layouts=stereo,${pad}[a]`);
  }

  const out = `seg_${String(index).padStart(3, "0")}.mp4`;
  await ffmpeg(
    [...args, "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]", "-t", duration.toFixed(3), ...x264, ...aac, out],
    { cwd: work },
  );
  return out;
}

/**
 * Renders the whole project to one MP4 and saves it, applying the editor's settings
 * (order, trims, transitions, volumes, captions, text). Progress and errors are written to
 * project.render so the page can show them. Never throws.
 */
export async function runRender(projectId: string, userId: string) {
  const work = await mkdtemp(path.join(tmpdir(), "studio-render-"));
  try {
    await connectDB();
    const project = await Project.findOne({ _id: projectId, userId }).lean();
    if (!project?.script) throw new Error("Write a script first.");
    const scenes = project.script.scenes;
    const issues = renderIssues(scenes, project.voice);
    if (issues.length) throw new Error(issues.map((i) => (i.sceneNumber ? `Scene ${i.sceneNumber} ${i.message}` : i.message)).join("; "));

    const mode = (project.voice?.mode ?? "tts") as Mode;
    const size = RENDER_SIZE[(project.aspectRatio ?? "9:16") as AspectRatio];
    const language = (project.language ?? "roman-urdu") as Language;
    const edit = editSettings(project.edit);
    const timeline = scenes.map(toTimelineScene);
    const segments = computeSegments(timeline, mode);

    // Make every sound effect the video uses before rendering, so no FFmpeg job waits on another.
    if (edit.sfxVolume > 0) {
      const ids = new Set(scenes.flatMap((s, i) => cleanSounds(s.sounds, segments[i].duration).map((x) => x.sound)));
      if (ids.size) await setRender(projectId, { step: "Preparing sound effects", progress: 4 });
      for (const id of ids) await soundFile(id);
    }

    // 1. One normalized segment per scene, with its trim and transitions.
    const files: string[] = [];
    const ambientOf = (i: number) =>
      new Set(i >= 0 && i < scenes.length ? cleanSounds(scenes[i].sounds, segments[i].duration).filter((s) => soundOf(s.sound)?.kind === "ambient").map((s) => s.sound) : []);
    for (const [i, scene] of scenes.entries()) {
      await setRender(projectId, { step: `Scene ${i + 1} of ${scenes.length}`, progress: Math.round(5 + (60 * i) / scenes.length) });
      files.push(
        await renderSegment({
          work,
          index: i,
          projectId,
          scene,
          duration: segments[i].duration,
          transitionIn: i === 0 ? "cut" : timeline[i].transition,
          transitionOut: i + 1 < timeline.length ? timeline[i + 1].transition : "cut",
          mode,
          edit,
          size,
          carryIn: i > 0 && timeline[i].transition === "cut" ? ambientOf(i - 1) : new Set(),
          carryOut: i + 1 < timeline.length && timeline[i + 1].transition === "cut" ? ambientOf(i + 1) : new Set(),
        }),
      );
    }

    // 2. Join them (same format, so no re-encode).
    await setRender(projectId, { step: "Joining scenes", progress: 68 });
    await writeFile(path.join(work, "list.txt"), files.map((f) => `file '${f}'`).join("\n"));
    await ffmpeg(["-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "joined.mp4"], { cwd: work });
    const joined = (await probe(path.join(work, "joined.mp4"))).duration;

    const recording = mode === "recording" && project.voice?.recordingFile ? abs(projectFileKey(projectId, "recording", project.voice.recordingFile)) : null;
    const recordingDuration = recording ? (project.voice?.recordingDuration ?? (await probe(recording)).duration) : null;
    const total = Math.max(joined, totalLength(segments, recordingDuration));
    const extend = Math.max(0, total - joined); // hold the last frame while the recording finishes

    // 3. Captions (edited ones win) and text overlays.
    let captionLines: TimedLine[] = [];
    if (project.finish?.captions !== false) {
      await setRender(projectId, { step: "Making captions", progress: 75 });
      if (edit.captionItems) {
        captionLines = edit.captionItems;
      } else {
        let transcript: TimedLine[] | null = null;
        if (mode === "recording" && recording) {
          const stored = project.voice?.transcript ?? [];
          transcript =
            stored.length && project.voice?.transcriptFile === project.voice?.recordingFile
              ? stored.map((l) => ({ text: l.text, start: l.start, end: l.end }))
              : await transcribe(recording, language, scenes.flatMap((s) => (s.dialogue ?? []).map((d) => d.line)).join(" "));
        }
        captionLines = autoCaptions(timeline, segments, mode, transcript);
      }
    }
    const overlays = edit.texts.filter((t) => t.text.trim() && t.end > t.start && t.start < total);

    // 4. Final mix: captions and text burned in, recording and music under it.
    await setRender(projectId, { step: "Final mix", progress: 82 });
    const inputs = ["-i", "joined.mp4"];
    const filters: string[] = [];
    let videoOut = "0:v";
    const videoFilters: string[] = [];
    if (extend > 0) videoFilters.push(`tpad=stop_mode=clone:stop_duration=${extend.toFixed(3)}`);
    if (captionLines.length || overlays.length) {
      const ass = toAss(
        { lines: captionLines, overlays, style: edit.captionStyle, position: edit.captionPosition, size: edit.captionSize },
        size.width,
        size.height,
      );
      await writeFile(path.join(work, "captions.ass"), ass, "utf8");
      videoFilters.push("subtitles=captions.ass");
    }
    if (videoFilters.length) {
      filters.push(`[0:v]${videoFilters.join(",")}[v]`);
      videoOut = "[v]";
    }

    // Start of the voice filter chain: the scenes' own audio (voices, clip sound, sound effects), with the recording on top.
    let voiceIn = "[0:a]";
    if (recording) {
      inputs.push("-i", recording);
      filters.push(
        "[0:a]aresample=48000,aformat=channel_layouts=stereo[scenes]",
        `[${inputCount(inputs) - 1}:a]volume=${vol(edit.voiceVolume)},aresample=48000,aformat=channel_layouts=stereo[rec]`,
        "[scenes][rec]amix=inputs=2:duration=longest:normalize=0[voice]",
      );
      voiceIn = "[voice]";
    }
    const musicFile = project.finish?.musicFile ? abs(projectFileKey(projectId, "music", project.finish.musicFile)) : null;
    const musicVolume = Math.min(100, Math.max(0, project.finish?.musicVolume ?? 15)) / 100;
    const musicStart = Math.min(Math.max(0, edit.musicStart), Math.max(0, total - 0.5));
    if (musicFile && musicVolume > 0) {
      inputs.push("-stream_loop", "-1", "-i", musicFile);
      const m = inputCount(inputs) - 1;
      const music = [
        "aresample=48000",
        "aformat=channel_layouts=stereo",
        `volume=${musicVolume.toFixed(2)}`,
        edit.musicFadeIn ? "afade=t=in:st=0:d=1.5" : null,
        musicStart > 0 ? `adelay=${Math.round(musicStart * 1000)}:all=1` : null,
        edit.musicFadeOut ? `afade=t=out:st=${Math.max(0, total - 1.5).toFixed(3)}:d=1.5` : null,
      ].filter(Boolean);
      filters.push(
        `${voiceIn}aresample=48000,aformat=channel_layouts=stereo[vo]`,
        `[${m}:a]${music.join(",")}[mu]`,
        `[vo][mu]amix=inputs=2:duration=first:normalize=0,apad=whole_dur=${total.toFixed(3)}[a]`,
      );
    } else {
      filters.push(`${voiceIn}aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=${total.toFixed(3)}[a]`);
    }

    const videoCodec = videoOut === "0:v" ? ["-c:v", "copy"] : x264;
    await ffmpeg(
      [...inputs, "-filter_complex", filters.join(";"), "-map", videoOut, "-map", "[a]", "-t", total.toFixed(3), ...videoCodec, ...aac, "-movflags", "+faststart", "final.mp4"],
      { cwd: work },
    );

    // 5. Save and swap in the new render.
    await setRender(projectId, { step: "Saving", progress: 97 });
    const file = `${Date.now()}.mp4`;
    const key = projectFileKey(projectId, "renders", file);
    await mkdir(path.dirname(abs(key)), { recursive: true });
    await copyFile(path.join(work, "final.mp4"), abs(key));
    if (project.render?.file) await removeFile(projectFileKey(projectId, "renders", project.render.file));
    await setRender(projectId, { status: "done", step: "Done", progress: 100, file, error: null, finishedAt: new Date() });
    await Project.updateOne({ _id: projectId }, { $set: { status: "done" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[render]", message);
    await setRender(projectId, { status: "failed", step: "Failed", error: message.slice(0, 600), finishedAt: new Date() }).catch(() => {});
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => {});
  }
}
