import "server-only";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { animateImage, StoppedError } from "../ai/video-local";
import { connectDB } from "../db";
import { probe } from "../media/ffmpeg";
import { Project } from "../models/Project";
import { projectFileKey } from "../render/render";
import { removeFile } from "../storage";
import { keyframeKey } from "./keyframes";
import { stripFormat } from "./prompts";

/** A job older than this is treated as dead (for example after a server restart). */
export const STALE_ANIMATE_MS = 2 * 60 * 60_000;
/** Longest clip the local model makes in one go; longer scenes hold the last frame. */
export const MAX_LOCAL_CLIP_SEC = 5;

const abs = (key: string) => path.join(process.cwd(), "storage", key);

function setScene(projectId: string, sceneId: string, fields: Record<string, unknown>) {
  const $set = Object.fromEntries(Object.entries(fields).map(([k, v]) => [`script.scenes.$.${k}`, v]));
  return Project.updateOne({ _id: projectId, "script.scenes._id": sceneId }, { $set });
}

/** What to tell the video model: the motion first, then the shot (it already sees the keyframe). */
export function motionPrompt(scene: { visual: string; motion?: string | null; camera?: string | null }) {
  return [scene.motion, stripFormat(scene.visual), scene.camera ? `Camera: ${scene.camera}` : "", "Smooth natural motion, consistent character, 3D cartoon animation."]
    .filter(Boolean)
    .join(". ")
    .replace(/\.\./g, ".");
}

/** Animates the scene's keyframe into a short clip on the local GPU and uses it as the scene's clip. */
export async function runAnimateClip(projectId: string, sceneId: string) {
  await connectDB();
  try {
    const project = await Project.findById(projectId, { script: 1, aspectRatio: 1 }).lean();
    const scene = project?.script?.scenes.find((s) => String(s._id) === sceneId);
    if (!project || !scene?.keyframeFile) throw new Error("Make the keyframe first.");
    await setScene(projectId, sceneId, { animateStatus: "running", animateProgress: 0, animateStartedAt: new Date() });

    const file = `anim-${sceneId}-${Date.now()}.mp4`;
    const output = abs(projectFileKey(projectId, "clips", file));
    await mkdir(path.dirname(output), { recursive: true });

    let lastSaved = 0;
    await animateImage({
      image: abs(keyframeKey(projectId, scene.keyframeFile)),
      prompt: motionPrompt(scene),
      seconds: Math.min(MAX_LOCAL_CLIP_SEC, scene.durationSec ?? 5),
      portrait: project.aspectRatio !== "16:9",
      output,
      onProgress: async (fraction) => {
        // Save at most every 2% so the page can show a progress bar without flooding the database.
        if (fraction - lastSaved < 0.02 && fraction < 1) return;
        lastSaved = fraction;
        await setScene(projectId, sceneId, { animateProgress: Math.round(fraction * 100) / 100 }).catch(() => undefined);
      },
    });
    const made = await probe(output);

    const fresh = await Project.findById(projectId, { script: 1 }).lean();
    const old = fresh?.script?.scenes.find((s) => String(s._id) === sceneId)?.clipFile;
    const saved = await setScene(projectId, sceneId, {
      clipFile: file,
      clipDuration: made.duration,
      clipHasAudio: false,
      animateStatus: null,
      animateError: null,
      animateProgress: null,
    });
    if (!saved.modifiedCount) await removeFile(projectFileKey(projectId, "clips", file));
    else if (old && old !== file) await removeFile(projectFileKey(projectId, "clips", old));
  } catch (error) {
    if (error instanceof StoppedError) {
      await setScene(projectId, sceneId, { animateStatus: null, animateProgress: null, animateError: null }).catch(() => undefined);
      return;
    }
    await setScene(projectId, sceneId, {
      animateStatus: "failed",
      animateProgress: null,
      animateError: (error instanceof Error ? error.message : String(error)).slice(0, 300),
    }).catch(() => undefined);
  }
}

/**
 * Animates several scenes one after another (the GPU makes one clip at a time). Scenes still waiting
 * get a fresh start time before each clip, so a long queue is not mistaken for a dead job; a scene
 * that is no longer "queued" (cancelled) is skipped.
 */
export async function runAnimateQueue(projectId: string, sceneIds: string[]) {
  await connectDB();
  for (const [i, sceneId] of sceneIds.entries()) {
    const waiting = sceneIds.slice(i);
    await Project.updateOne(
      { _id: projectId },
      { $set: { "script.scenes.$[s].animateStartedAt": new Date() } },
      { arrayFilters: [{ "s._id": { $in: waiting }, "s.animateStatus": "queued" }] },
    ).catch(() => undefined);
    const project = await Project.findById(projectId, { script: 1 }).lean();
    const scene = project?.script?.scenes.find((s) => String(s._id) === sceneId);
    if (scene?.animateStatus !== "queued") continue;
    await runAnimateClip(projectId, sceneId);
  }
}
