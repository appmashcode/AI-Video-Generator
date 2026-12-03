import "server-only";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { makeTalkingClip } from "../ai/talking";
import { connectDB } from "../db";
import { probe } from "../media/ffmpeg";
import { Project } from "../models/Project";
import { projectFileKey } from "../render/render";
import { removeFile } from "../storage";
import { voiceKey } from "../voice/scene-voices";
import { keyframeKey } from "./keyframes";

/** A job older than this is treated as dead (for example after a server restart), so it can be started again. */
export const STALE_TALK_MS = 30 * 60_000;

const abs = (key: string) => path.join(process.cwd(), "storage", key);

function setScene(projectId: string, sceneId: string, fields: Record<string, unknown>) {
  const $set = Object.fromEntries(Object.entries(fields).map(([k, v]) => [`script.scenes.$.${k}`, v]));
  return Project.updateOne({ _id: projectId, "script.scenes._id": sceneId }, { $set });
}

/** Makes the scene's talking clip from its keyframe and AI voice, then uses it as the scene's clip. */
export async function runTalkingClip(projectId: string, sceneId: string) {
  await connectDB();
  try {
    const project = await Project.findById(projectId, { script: 1 }).lean();
    const scene = project?.script?.scenes.find((s) => String(s._id) === sceneId);
    if (!scene?.keyframeFile || !scene.voiceFile) throw new Error("The scene needs a keyframe and an AI voice.");

    await setScene(projectId, sceneId, { talkStatus: "running" });
    const file = `talk-${sceneId}-${Date.now()}.mp4`;
    const output = abs(projectFileKey(projectId, "clips", file));
    await mkdir(path.dirname(output), { recursive: true });

    await makeTalkingClip({ image: abs(keyframeKey(projectId, scene.keyframeFile)), audio: abs(voiceKey(projectId, scene.voiceFile)), output });
    const info = await probe(output);

    // Read again: the old clip may have changed while the job ran.
    const fresh = await Project.findById(projectId, { script: 1 }).lean();
    const old = fresh?.script?.scenes.find((s) => String(s._id) === sceneId)?.clipFile;
    const saved = await setScene(projectId, sceneId, {
      clipFile: file,
      clipDuration: info.duration,
      clipHasAudio: false,
      talkStatus: null,
      talkError: null,
    });
    if (!saved.modifiedCount) await removeFile(projectFileKey(projectId, "clips", file)); // the scene was deleted
    else if (old) await removeFile(projectFileKey(projectId, "clips", old));
  } catch (error) {
    await setScene(projectId, sceneId, {
      talkStatus: "failed",
      talkError: (error instanceof Error ? error.message : String(error)).slice(0, 300),
    }).catch(() => undefined);
  }
}
