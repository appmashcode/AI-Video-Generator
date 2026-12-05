"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { VOICE_MODES, VOICES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Project } from "@/lib/models/Project";
import { renderIssues } from "@/lib/render/readiness";
import { projectFileKey, runRender, STALE_RENDER_MS } from "@/lib/render/render";
import { talkingAvailable } from "@/lib/ai/talking";
import { localVideoAvailable, stopLocalVideo } from "@/lib/ai/video-local";
import { runAnimateClip, runAnimateQueue, STALE_ANIMATE_MS } from "@/lib/script/animate-clips";
import { runTalkingClip, STALE_TALK_MS } from "@/lib/script/talking-clips";
import { removeFile } from "@/lib/storage";
import { characterVoices, generateProjectVoices, looksOf, resolveCast, speakersOf, voiceKey } from "@/lib/voice/scene-voices";

export type ActionState = { ok?: string; error?: string } | undefined;

async function ownProject(projectId: string) {
  const user = await getCurrentUser();
  if (!isValidObjectId(projectId)) return null;
  await connectDB();
  const project = await Project.findOne({ _id: projectId, userId: user.id }).lean();
  return project ? { user, project, id: String(project._id) } : null;
}

/** Removes every scene's AI voice (used when the voice cast changes). */
async function clearVoices(id: string, scenes: { voiceFile?: string | null }[]) {
  await Promise.all(scenes.filter((s) => s.voiceFile).map((s) => removeFile(voiceKey(id, s.voiceFile!))));
  await Project.updateOne(
    { _id: id },
    { $set: { "script.scenes.$[].voiceFile": null, "script.scenes.$[].voiceDuration": null, "script.scenes.$[].voiceLines": [] } },
  );
}

export async function saveVoiceMode(formData: FormData) {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  const mode = String(formData.get("mode") ?? "");
  if (!owned || !VOICE_MODES.some((m) => m.value === mode)) return;
  await Project.updateOne({ _id: owned.id }, { $set: { "voice.mode": mode } });
  revalidatePath(`/projects/${owned.id}`);
}

export async function saveVoiceCast(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned?.project.script) return { error: "Write a script first." };

  const speakers = speakersOf(owned.project.script.scenes);
  const allowed = new Set<string>(VOICES.map((v) => v.value));
  const cast = speakers.map((speaker, i) => {
    const voice = String(formData.get(`voice_${i}`) ?? "");
    return { speaker, voice: allowed.has(voice) ? voice : "Fenrir" };
  });
  const before = JSON.stringify(resolveCast(speakers, owned.project.voice?.cast ?? [], await characterVoices(owned.user.id, owned.project.characterIds ?? [], owned.project.roles), looksOf(owned.project.script, owned.project.roles ?? [])));
  // Keep the cast's parts in step, so the cast editor shows the same voices.
  const byName = new Map(cast.map((c) => [c.speaker.toLowerCase(), c.voice]));
  const roles = (owned.project.roles ?? []).map((r) => ({ ...r, voice: byName.get(r.name.toLowerCase()) ?? r.voice ?? null }));
  await Project.updateOne({ _id: owned.id }, { $set: { "voice.cast": cast, ...(roles.length ? { roles } : {}) } });
  // Voices made with the old cast no longer match.
  if (before !== JSON.stringify(cast)) await clearVoices(owned.id, owned.project.script.scenes);

  revalidatePath(`/projects/${owned.id}`);
  return { ok: "Voices saved. Generate the AI voices again to hear them." };
}

export async function generateVoices(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const projectId = String(formData.get("projectId") ?? "");
  try {
    const result = await generateProjectVoices(user.id, projectId);
    revalidatePath(`/projects/${projectId}`);
    const note = result.usedBackup ? " Some lines used the backup voice because the main AI voice was busy." : "";
    if (result.errors.length) {
      return { ok: result.voiced ? `${result.voiced} scenes voiced.${note}` : undefined, error: `${result.errors.length} scenes failed: ${result.errors[0]}` };
    }
    return { ok: `${result.voiced} scene${result.voiced === 1 ? "" : "s"} voiced.${note}` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Voice generation failed." };
  }
}

export async function removeClip(formData: FormData) {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  const sceneId = String(formData.get("sceneId") ?? "");
  if (!owned?.project.script || !isValidObjectId(sceneId)) return;
  const scene = owned.project.script.scenes.find((s) => String(s._id) === sceneId);
  if (!scene?.clipFile) return;
  await Project.updateOne(
    { _id: owned.id, "script.scenes._id": sceneId },
    { $set: { "script.scenes.$.clipFile": null, "script.scenes.$.clipDuration": null, "script.scenes.$.clipHasAudio": false } },
  );
  await removeFile(projectFileKey(owned.id, "clips", scene.clipFile));
  revalidatePath(`/projects/${owned.id}`);
}

/** Starts a free local talking clip for one scene (keyframe + AI voice → the face speaks). */
export async function makeTalking(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  const sceneId = String(formData.get("sceneId") ?? "");
  if (!owned?.project.script || !isValidObjectId(sceneId)) return { error: "Scene not found." };
  if (!talkingAvailable()) return { error: "Local talking clips are not set up on this computer." };
  const scene = owned.project.script.scenes.find((s) => String(s._id) === sceneId);
  if (!scene?.keyframeFile) return { error: "Make the keyframe first." };
  if (!scene.voiceFile) return { error: "Generate the AI voices first (Voice section below)." };

  // Claim the job atomically so a double click can't start two.
  const staleBefore = new Date(Date.now() - STALE_TALK_MS);
  const claimed = await Project.updateOne(
    {
      _id: owned.id,
      script: { $exists: true },
      "script.scenes": { $elemMatch: { _id: sceneId, $or: [{ talkStatus: { $nin: ["queued", "running"] } }, { talkStartedAt: { $lt: staleBefore } }] } },
    },
    { $set: { "script.scenes.$[s].talkStatus": "queued", "script.scenes.$[s].talkError": null, "script.scenes.$[s].talkStartedAt": new Date() } },
    { arrayFilters: [{ "s._id": scene._id }] },
  );
  if (!claimed.modifiedCount) return { error: "This scene is already being made." };

  const projectId = owned.id;
  after(() => runTalkingClip(projectId, sceneId));
  revalidatePath(`/projects/${projectId}`);
  return { ok: "Started." };
}

/** Starts a free local image-to-video clip for one scene (Wan 2.2 on this PC; slow). */
export async function makeAnimation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  const sceneId = String(formData.get("sceneId") ?? "");
  if (!owned?.project.script || !isValidObjectId(sceneId)) return { error: "Scene not found." };
  if (!localVideoAvailable()) return { error: "The local video model is not set up on this computer." };
  const scene = owned.project.script.scenes.find((s) => String(s._id) === sceneId);
  if (!scene?.keyframeFile) return { error: "Make the keyframe first." };

  const staleBefore = new Date(Date.now() - STALE_ANIMATE_MS);
  const claimed = await Project.updateOne(
    {
      _id: owned.id,
      "script.scenes": { $elemMatch: { _id: sceneId, $or: [{ animateStatus: { $nin: ["queued", "running"] } }, { animateStartedAt: { $lt: staleBefore } }] } },
    },
    { $set: { "script.scenes.$[s].animateStatus": "queued", "script.scenes.$[s].animateError": null, "script.scenes.$[s].animateProgress": 0, "script.scenes.$[s].animateStartedAt": new Date() } },
    { arrayFilters: [{ "s._id": scene._id }] },
  );
  if (!claimed.modifiedCount) return { error: "This scene is already being animated." };

  const projectId = owned.id;
  after(() => runAnimateClip(projectId, sceneId));
  revalidatePath(`/projects/${projectId}`);
  return { ok: "Started." };
}

/** Animates the chosen scenes on the local GPU, one after another. */
export async function makeAllAnimations(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned?.project.script) return { error: "Write a script first." };
  if (!localVideoAvailable()) return { error: "The local video model is not set up on this computer." };
  const chosen = new Set(formData.getAll("sceneIds").map(String));
  const staleBefore = Date.now() - STALE_ANIMATE_MS;
  const busy = (s: { animateStatus?: string | null; animateStartedAt?: Date | null }) =>
    (s.animateStatus === "queued" || s.animateStatus === "running") && !!s.animateStartedAt && new Date(s.animateStartedAt).getTime() > staleBefore;
  // Keep the scene order of the script.
  const todo = owned.project.script.scenes.filter((s) => chosen.has(String(s._id)) && s.keyframeFile && !busy(s));
  if (!todo.length) return { error: "Choose at least one scene that has a keyframe and is not being animated." };

  const ids = todo.map((s) => s._id);
  await Project.updateOne(
    { _id: owned.id },
    {
      $set: {
        "script.scenes.$[s].animateStatus": "queued",
        "script.scenes.$[s].animateError": null,
        "script.scenes.$[s].animateProgress": 0,
        "script.scenes.$[s].animateStartedAt": new Date(),
      },
    },
    { arrayFilters: [{ "s._id": { $in: ids } }] },
  );
  const projectId = owned.id;
  after(() => runAnimateQueue(projectId, ids.map(String)));
  revalidatePath(`/projects/${projectId}`);
  return { ok: `Animating ${todo.length} ${todo.length === 1 ? "scene" : "scenes"}, one after another.` };
}

/**
 * Stops animating: takes the waiting scenes out of the queue and, with current=1, also stops the
 * scene being made now (its old clip, if any, is kept).
 */
export async function cancelAnimations(formData: FormData) {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned) return;
  await Project.updateOne(
    { _id: owned.id },
    { $set: { "script.scenes.$[s].animateStatus": null, "script.scenes.$[s].animateProgress": null } },
    { arrayFilters: [{ "s.animateStatus": "queued" }] },
  );
  const running = owned.project.script?.scenes.some((s) => s.animateStatus === "running");
  if (formData.get("current") === "1" && running) await stopLocalVideo();
  revalidatePath(`/projects/${owned.id}`);
}

/** Starts talking clips for every scene that has a keyframe, an AI voice and no clip being made. */
export async function makeAllTalking(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned?.project.script) return { error: "Write a script first." };
  if (!talkingAvailable()) return { error: "Local talking clips are not set up on this computer." };
  const redo = formData.get("redo") === "1";
  const staleBefore = Date.now() - STALE_TALK_MS;
  const todo = owned.project.script.scenes.filter(
    (s) =>
      s.keyframeFile &&
      s.voiceFile &&
      (redo || !s.clipFile) &&
      !((s.talkStatus === "queued" || s.talkStatus === "running") && s.talkStartedAt && new Date(s.talkStartedAt).getTime() > staleBefore),
  );
  if (!todo.length) return { error: "No scene is ready: each needs a keyframe and an AI voice (and no clip yet)." };

  const ids = todo.map((s) => s._id);
  await Project.updateOne(
    { _id: owned.id },
    { $set: { "script.scenes.$[s].talkStatus": "queued", "script.scenes.$[s].talkError": null, "script.scenes.$[s].talkStartedAt": new Date() } },
    { arrayFilters: [{ "s._id": { $in: ids } }] },
  );
  const projectId = owned.id;
  // One after another: the GPU makes one clip at a time anyway.
  after(async () => {
    for (const id of ids) await runTalkingClip(projectId, String(id));
  });
  revalidatePath(`/projects/${projectId}`);
  return { ok: `Making ${todo.length} talking ${todo.length === 1 ? "clip" : "clips"}. About 1 to 3 minutes each.` };
}

export async function removeRecording(formData: FormData) {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  const file = owned?.project.voice?.recordingFile;
  if (!owned || !file) return;
  await Project.updateOne({ _id: owned.id }, { $set: { "voice.recordingFile": null, "voice.recordingDuration": null } });
  await removeFile(projectFileKey(owned.id, "recording", file));
  revalidatePath(`/projects/${owned.id}`);
}

export async function removeMusic(formData: FormData) {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  const file = owned?.project.finish?.musicFile;
  if (!owned || !file) return;
  await Project.updateOne({ _id: owned.id }, { $set: { "finish.musicFile": null } });
  await removeFile(projectFileKey(owned.id, "music", file));
  revalidatePath(`/projects/${owned.id}`);
}

export async function saveFinish(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned) return { error: "Project not found." };
  const volume = Math.min(100, Math.max(0, Math.round(Number(formData.get("musicVolume") ?? 15)) || 0));
  await Project.updateOne(
    { _id: owned.id },
    { $set: { "finish.captions": formData.get("captions") === "on", "finish.musicVolume": volume } },
  );
  revalidatePath(`/projects/${owned.id}`);
  return { ok: "Saved." };
}

export async function startRender(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned?.project.script) return { error: "Write a script first." };

  const issues = renderIssues(owned.project.script.scenes, owned.project.voice);
  if (issues.length) {
    const first = issues[0];
    return { error: first.sceneNumber ? `Scene ${first.sceneNumber} ${first.message}.` : first.message };
  }

  // Claim the render atomically so a double click can't start two.
  const staleBefore = new Date(Date.now() - STALE_RENDER_MS);
  const claimed = await Project.updateOne(
    { _id: owned.id, $or: [{ "render.status": { $ne: "running" } }, { "render.startedAt": { $lt: staleBefore } }] },
    { $set: { "render.status": "running", "render.step": "Starting", "render.progress": 1, "render.error": null, "render.startedAt": new Date(), "render.finishedAt": null } },
  );
  if (!claimed.modifiedCount) return { error: "A render is already running." };

  const userId = owned.user.id;
  const projectId = owned.id;
  // Render after the response, so the page can show progress while FFmpeg works.
  after(() => runRender(projectId, userId));
  revalidatePath(`/projects/${projectId}`);
  return { ok: "Render started." };
}
