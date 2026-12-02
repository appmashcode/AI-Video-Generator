import "server-only";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { transcribe, type TimedText } from "../ai/transcribe";
import type { AspectRatio, Language } from "../constants";
import { connectDB } from "../db";
import { ffmpeg, probe } from "../media/ffmpeg";
import { Project, type RenderState, type SceneDoc } from "../models/Project";
import { keyframeKey } from "../script/keyframes";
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
/** The AI voice starts this long after its scene starts. */
const VOICE_DELAY = 0.2;
/** A render stuck in "running" for longer than this is treated as dead (e.g. the server restarted). */
export const STALE_RENDER_MS = 20 * 60_000;

async function setRender(projectId: string, patch: Partial<RenderState>) {
  const $set = Object.fromEntries(Object.entries(patch).map(([k, v]) => [`render.${k}`, v]));
  await Project.updateOne({ _id: projectId }, { $set });
}

/** Spreads a scene's dialogue lines over its time span by length (used when we have no exact timing). */
function spreadLines(lines: string[], start: number, end: number): TimedText[] {
  const total = lines.reduce((n, l) => n + l.length, 0) || 1;
  let t = start;
  return lines.map((text) => {
    const d = ((end - start) * text.length) / total;
    const item = { text, start: t, end: t + d };
    t += d;
    return item;
  });
}

const x264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS)];
const aac = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"];

/** Renders one scene to a normalized MP4 segment (same size, fps and audio format for every scene). */
async function renderSegment(
  work: string,
  index: number,
  projectId: string,
  scene: SceneDoc,
  mode: "clip" | "tts" | "recording",
  size: { width: number; height: number },
) {
  const { width: W, height: H } = size;
  const voiceDuration = mode === "tts" && scene.voiceFile ? (scene.voiceDuration ?? 0) : 0;
  const duration = Math.max(scene.durationSec || 5, voiceDuration ? voiceDuration + VOICE_DELAY + 0.3 : 0);
  const args: string[] = [];
  const filters: string[] = [];
  const cover = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;

  // Video input 0: the uploaded clip, or the keyframe with a slow zoom.
  if (scene.clipFile) {
    args.push("-i", abs(projectFileKey(projectId, "clips", scene.clipFile)));
    const clipLength = scene.clipDuration ?? duration;
    const hold = Math.max(0, duration - clipLength); // freeze the last frame if the voice runs longer than the clip
    filters.push(`[0:v]${cover},fps=${FPS}${hold > 0 ? `,tpad=stop_mode=clone:stop_duration=${hold.toFixed(3)}` : ""},format=yuv420p[v]`);
  } else if (scene.keyframeFile) {
    args.push("-loop", "1", "-framerate", String(FPS), "-t", duration.toFixed(3), "-i", abs(keyframeKey(projectId, scene.keyframeFile)));
    const frames = Math.ceil(duration * FPS);
    filters.push(
      `[0:v]scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},` +
        `zoompan=z='min(1+0.12*on/${frames},1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS},setsar=1,format=yuv420p[v]`,
    );
  } else {
    throw new Error(`Scene ${index + 1} has no clip or keyframe.`);
  }

  // Audio: the clip's sound, the AI voice on top of it, or silence.
  const clipAudio = scene.clipFile && scene.clipHasAudio;
  if (mode === "tts" && scene.voiceFile) {
    args.push("-i", abs(voiceKey(projectId, scene.voiceFile)));
    const delayMs = Math.round(VOICE_DELAY * 1000);
    if (clipAudio) {
      filters.push(`[0:a]volume=0.25[bg]`, `[1:a]adelay=${delayMs}:all=1[vo]`, `[bg][vo]amix=inputs=2:duration=longest:normalize=0[mix]`);
    } else {
      filters.push(`[1:a]adelay=${delayMs}:all=1[mix]`);
    }
  } else if (clipAudio && mode !== "recording") {
    // Clip mode keeps the clip's sound; in AI-voice mode a scene without lines keeps it quietly as ambience.
    filters.push(`[0:a]volume=${mode === "clip" ? "1" : "0.25"}[mix]`);
  } else {
    args.push("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo");
    filters.push(`[${args.filter((a) => a === "-i").length - 1}:a]anull[mix]`);
  }
  filters.push(`[mix]aresample=48000,aformat=channel_layouts=stereo,apad[a]`);

  const out = `seg_${String(index).padStart(3, "0")}.mp4`;
  await ffmpeg(
    [...args, "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]", "-t", duration.toFixed(3), ...x264, ...aac, out],
    { cwd: work },
  );
  return { file: out, duration };
}

/**
 * Renders the whole project to one MP4 and saves it. Progress and errors are written to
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

    const mode = project.voice?.mode ?? "tts";
    const size = RENDER_SIZE[(project.aspectRatio ?? "9:16") as AspectRatio];
    const language = (project.language ?? "roman-urdu") as Language;

    // 1. One normalized segment per scene.
    const segments: { file: string; duration: number }[] = [];
    for (const [i, scene] of scenes.entries()) {
      await setRender(projectId, { step: `Scene ${i + 1} of ${scenes.length}`, progress: Math.round(5 + (60 * i) / scenes.length) });
      segments.push(await renderSegment(work, i, projectId, scene, mode, size));
    }

    // 2. Join them (same format, so no re-encode).
    await setRender(projectId, { step: "Joining scenes", progress: 68 });
    await writeFile(path.join(work, "list.txt"), segments.map((s) => `file '${s.file}'`).join("\n"));
    await ffmpeg(["-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "joined.mp4"], { cwd: work });
    let total = (await probe(path.join(work, "joined.mp4"))).duration;

    // 3. Captions.
    const recording = mode === "recording" && project.voice?.recordingFile ? abs(projectFileKey(projectId, "recording", project.voice.recordingFile)) : null;
    const recordingDuration = recording ? (project.voice?.recordingDuration ?? (await probe(recording)).duration) : 0;
    const extend = Math.max(0, recordingDuration + 0.3 - total); // hold the last frame while the recording finishes
    total += extend;

    let captionLines: TimedText[] = [];
    if (project.finish?.captions !== false) {
      await setRender(projectId, { step: "Making captions", progress: 75 });
      let offset = 0;
      if (mode === "recording" && recording) {
        const stored = project.voice?.transcript ?? [];
        if (stored.length && project.voice?.transcriptFile === project.voice?.recordingFile) {
          captionLines = stored.map((l) => ({ text: l.text, start: l.start, end: l.end }));
        } else {
          const hint = scenes.flatMap((s) => (s.dialogue ?? []).map((d) => d.line)).join(" ");
          captionLines = await transcribe(recording, language, hint);
        }
      } else {
        for (const [i, scene] of scenes.entries()) {
          const start = offset;
          offset += segments[i].duration;
          if (mode === "tts" && scene.voiceLines?.length) {
            captionLines.push(...scene.voiceLines.map((l) => ({ text: l.text, start: start + VOICE_DELAY + l.start, end: start + VOICE_DELAY + l.end })));
          } else if (scene.dialogue?.length) {
            captionLines.push(...spreadLines(scene.dialogue.map((d) => d.line), start + 0.2, start + segments[i].duration - 0.2));
          }
        }
      }
    }

    // 4. Final mix: captions burned in, recording and music under it.
    await setRender(projectId, { step: "Final mix", progress: 82 });
    const inputs = ["-i", "joined.mp4"];
    const filters: string[] = [];
    let videoOut = "0:v";
    const videoFilters: string[] = [];
    if (extend > 0) videoFilters.push(`tpad=stop_mode=clone:stop_duration=${extend.toFixed(3)}`);
    if (captionLines.length) {
      await writeFile(path.join(work, "captions.ass"), toAss(captionLines, size.width, size.height), "utf8");
      videoFilters.push("subtitles=captions.ass");
    }
    if (videoFilters.length) {
      filters.push(`[0:v]${videoFilters.join(",")}[v]`);
      videoOut = "[v]";
    }

    let voiceIn = "[0:a]";
    if (recording) {
      inputs.push("-i", recording);
      voiceIn = `[${inputs.filter((a) => a === "-i").length - 1}:a]`;
    }
    const musicFile = project.finish?.musicFile ? abs(projectFileKey(projectId, "music", project.finish.musicFile)) : null;
    const musicVolume = Math.min(100, Math.max(0, project.finish?.musicVolume ?? 15)) / 100;
    if (musicFile && musicVolume > 0) {
      inputs.push("-stream_loop", "-1", "-i", musicFile);
      const m = inputs.filter((a) => a === "-i").length - 1;
      const fadeStart = Math.max(0, total - 1.5).toFixed(3);
      filters.push(
        `${voiceIn}aresample=48000,aformat=channel_layouts=stereo[vo]`,
        `[${m}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${musicVolume.toFixed(2)},afade=t=out:st=${fadeStart}:d=1.5[mu]`,
        `[vo][mu]amix=inputs=2:duration=first:normalize=0,apad[a]`,
      );
    } else {
      filters.push(`${voiceIn}aresample=48000,aformat=channel_layouts=stereo,apad[a]`);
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
