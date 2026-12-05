import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { animateFace } from "../ai/talking";
import { textAI } from "../ai/text";
import { castNames } from "../cast";
import { connectDB } from "../db";
import { ffmpeg, probe } from "../media/ffmpeg";
import { Character } from "../models/Character";
import { Project } from "../models/Project";
import { projectFileKey } from "../render/render";
import { removeFile } from "../storage";
import { voiceKey } from "../voice/scene-voices";
import { keyframeKey } from "./keyframes";

/** A job older than this is treated as dead (for example after a server restart), so it can be started again. */
export const STALE_TALK_MS = 30 * 60_000;

const FPS = 25;
const MIN_TALK_SEC = 0.6; // shorter lines are too short to animate well; the face just stays still
const abs = (key: string) => path.join(process.cwd(), "storage", key);

type Box = { x: number; y: number; w: number; h: number }; // pixels
type Segment = { start: number; end: number; speaker: string | null };

function setScene(projectId: string, sceneId: string, fields: Record<string, unknown>) {
  const $set = Object.fromEntries(Object.entries(fields).map(([k, v]) => [`script.scenes.$.${k}`, v]));
  return Project.updateOne({ _id: projectId, "script.scenes._id": sceneId }, { $set });
}

/**
 * Splits the scene's voice into who speaks when. Voice lines are stored in dialogue order, so line i
 * belongs to dialogue[i]. Back-to-back lines by the same speaker are joined so the face keeps moving.
 */
export function speakingSegments(
  lines: { start: number; end: number }[],
  dialogue: { speaker: string }[],
  total: number,
): Segment[] {
  const out: Segment[] = [];
  let t = 0;
  lines.forEach((line, i) => {
    const speaker = dialogue[i]?.speaker ?? null;
    const last = out[out.length - 1];
    if (last && last.speaker === speaker && speaker) {
      last.end = line.end; // same speaker again: keep talking through the small pause
    } else {
      if (line.start - t > 0.05) out.push({ start: t, end: line.start, speaker: null });
      out.push({ start: Math.max(t, line.start), end: line.end, speaker });
    }
    t = line.end;
  });
  if (total - t > 0.05) out.push({ start: t, end: total, speaker: null });
  return out.filter((s) => s.end - s.start > 0.01);
}

/** Asks Gemini where each speaker's face is in the keyframe. Speakers it can't see are left out. */
async function findFaces(image: Buffer, mimeType: string, size: { width: number; height: number }, speakers: { name: string; looks: string }[]) {
  const reply = await textAI.generate(
    `Find the face of each of these characters in the image:\n${speakers.map((s) => `- ${s.name}: ${s.looks || s.name}`).join("\n")}\n` +
      `Reply as JSON: {"faces":[{"name":"<exact name from the list>","box_2d":[ymin,xmin,ymax,xmax]}]} with coordinates from 0 to 1000. ` +
      `The box covers just the face/head (for animals and robots, the head). Leave out characters that are not visible.`,
    { json: true, timeoutMs: 45_000, images: [{ mimeType, data: image }] },
  );
  const parsed = JSON.parse(reply) as { faces?: { name?: string; box_2d?: number[] }[] };
  const faces = new Map<string, Box>();
  for (const f of parsed.faces ?? []) {
    const b = f.box_2d;
    if (!f.name || !Array.isArray(b) || b.length !== 4) continue;
    const [y0, x0, y1, x1] = b.map((v) => Math.min(1000, Math.max(0, Number(v))) / 1000);
    if (!(x1 > x0 && y1 > y0)) continue;
    faces.set(f.name, { x: x0 * size.width, y: y0 * size.height, w: (x1 - x0) * size.width, h: (y1 - y0) * size.height });
  }
  return faces;
}

/**
 * The square around one face that JoyVASA animates. Large enough for the head to move, small enough
 * that other characters' faces stay out of it (the biggest face in the crop is the one that talks).
 */
function cropAround(face: Box, size: { width: number; height: number }) {
  const side = Math.min(size.width, size.height, Math.max(face.w, face.h) * 2.4);
  const even = (v: number) => Math.max(2, Math.floor(v / 2) * 2);
  const w = even(side);
  const cx = face.x + face.w / 2;
  const cy = face.y + face.h * 0.55;
  const x = even(Math.min(Math.max(0, cx - w / 2), size.width - w));
  const y = even(Math.min(Math.max(0, cy - w / 2), size.height - w));
  return { x, y, w, h: w };
}

const encode = ["-r", String(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-an"];

/** Builds the scene's talking clip in `work` and returns its path. */
async function buildClip(work: string, keyframe: string, voice: string, segments: Segment[], faces: Map<string, Box>, size: { width: number; height: number }) {
  const wav = path.join(work, "voice.wav");
  await ffmpeg(["-i", voice, "-ac", "1", "-ar", "16000", wav]);
  const parts: string[] = [];
  let animated = 0;
  let failure: { speaker: string; message: string } | null = null;

  for (const [i, seg] of segments.entries()) {
    const part = path.join(work, `part-${i}.mp4`);
    const duration = (seg.end - seg.start).toFixed(3);
    const face = seg.speaker ? faces.get(seg.speaker) : undefined;
    const talk = seg.speaker && seg.end - seg.start >= MIN_TALK_SEC;

    if (talk) {
      // Animate just this speaker: crop around their face (or the whole image if we don't know where it is).
      const crop = face ? cropAround(face, size) : null;
      const ref = path.join(work, `ref-${i}.png`);
      const audio = path.join(work, `audio-${i}.wav`);
      await ffmpeg(["-i", keyframe, "-frames:v", "1", ...(crop ? ["-vf", `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y}`] : []), ref]);
      await ffmpeg(["-ss", seg.start.toFixed(3), "-t", duration, "-i", wav, "-ac", "1", "-ar", "16000", audio]);
      try {
        const out = path.join(work, `out-${i}`);
        await mkdir(out, { recursive: true });
        const video = await animateFace({ reference: ref, audio, outputDir: out });
        const c = crop ?? { x: 0, y: 0, w: size.width, h: size.height };
        await ffmpeg([
          "-loop", "1", "-i", keyframe, "-i", video,
          "-filter_complex", `[1:v]scale=${c.w}:${c.h},setsar=1[f];[0:v]scale=${size.width}:${size.height},setsar=1[b];[b][f]overlay=${c.x}:${c.y}:eof_action=repeat,fps=${FPS}`,
          "-t", duration, ...encode, part,
        ]);
        animated++;
        parts.push(part);
        continue;
      } catch (error) {
        // One line failing (e.g. no face found) shouldn't lose the whole scene: keep that part still.
        failure = { speaker: seg.speaker!, message: error instanceof Error ? error.message : String(error) };
      }
    }
    await ffmpeg(["-loop", "1", "-i", keyframe, "-vf", `scale=${size.width}:${size.height},setsar=1,fps=${FPS}`, "-t", duration, ...encode, part]);
    parts.push(part);
  }
  if (!animated) {
    if (failure && /no face|crop|NoneType/i.test(failure.message)) {
      throw new Error(`${failure.speaker}'s face could not be animated. This works on faces with eyes and a mouth (people, cartoon animals), not robots or masks. The scene keeps its slow zoom; a Kling or Dreamina clip can be uploaded instead.`);
    }
    throw new Error(failure?.message ?? "No face could be animated in this keyframe.");
  }

  const list = path.join(work, "parts.txt");
  await writeFile(list, parts.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"));
  const joined = path.join(work, "joined.mp4");
  await ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", joined]);
  return joined;
}

/** Makes the scene's talking clip from its keyframe and AI voice, then uses it as the scene's clip. */
export async function runTalkingClip(projectId: string, sceneId: string) {
  await connectDB();
  const work = path.join(os.tmpdir(), `talk-${sceneId}-${Date.now()}`);
  try {
    const project = await Project.findById(projectId, { script: 1, characterIds: 1, roles: 1 }).lean();
    const scene = project?.script?.scenes.find((s) => String(s._id) === sceneId);
    if (!project || !scene?.keyframeFile || !scene.voiceFile) throw new Error("The scene needs a keyframe and an AI voice.");
    await setScene(projectId, sceneId, { talkStatus: "running" });
    await mkdir(work, { recursive: true });

    const keyframe = abs(keyframeKey(projectId, scene.keyframeFile));
    const voice = abs(voiceKey(projectId, scene.voiceFile));
    const info = await probe(keyframe);
    const size = { width: info.width ?? 720, height: info.height ?? 1280 };
    const total = scene.voiceDuration ?? (await probe(voice)).duration;
    const lines = scene.voiceLines?.length === scene.dialogue?.length ? scene.voiceLines! : [{ start: 0, end: total }];
    const dialogue = scene.voiceLines?.length === scene.dialogue?.length ? scene.dialogue : [{ speaker: scene.dialogue?.[0]?.speaker ?? "" }];
    const segments = speakingSegments(lines, dialogue, total);

    // Where is each speaker's face? Characters from the project get their look as a hint.
    const speakers = [...new Set(segments.map((s) => s.speaker).filter((s): s is string => !!s))];
    const playing = castNames(project.roles);
    const characters = (await Character.find({ _id: { $in: project.characterIds } }, { name: 1, dnaPrompt: 1 }).lean()).map((c) => ({
      ...c,
      name: playing.get(String(c._id)) ?? c.name, // the part it plays in this story
    }));
    const looks = (name: string) => {
      const c = characters.find((c) => c.name.toLowerCase() === name.toLowerCase() || name.toLowerCase().includes(c.name.toLowerCase()));
      return c ? c.dnaPrompt.slice(0, 240) : "";
    };
    let faces = new Map<string, Box>();
    try {
      const mime = /\.png$/i.test(keyframe) ? "image/png" : /\.webp$/i.test(keyframe) ? "image/webp" : "image/jpeg";
      faces = await findFaces(await readFile(keyframe), mime, size, speakers.map((name) => ({ name, looks: looks(name) })));
    } catch {
      // Without face positions JoyVASA animates the biggest face, which is right for one-character scenes.
    }

    const clip = await buildClip(work, keyframe, voice, segments, faces, size);
    const file = `talk-${sceneId}-${Date.now()}.mp4`;
    const output = abs(projectFileKey(projectId, "clips", file));
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, await readFile(clip));
    const made = await probe(output);

    // Read again: the old clip may have changed while the job ran.
    const fresh = await Project.findById(projectId, { script: 1 }).lean();
    const old = fresh?.script?.scenes.find((s) => String(s._id) === sceneId)?.clipFile;
    const saved = await setScene(projectId, sceneId, { clipFile: file, clipDuration: made.duration, clipHasAudio: false, talkStatus: null, talkError: null });
    if (!saved.modifiedCount) await removeFile(projectFileKey(projectId, "clips", file)); // the scene was deleted
    else if (old && old !== file) await removeFile(projectFileKey(projectId, "clips", old));
  } catch (error) {
    await setScene(projectId, sceneId, {
      talkStatus: "failed",
      talkError: (error instanceof Error ? error.message : String(error)).slice(0, 300),
    }).catch(() => undefined);
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}
