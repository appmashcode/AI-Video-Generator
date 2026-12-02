"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dnaForScene } from "@/lib/ai/character-dna";
import { writeScript } from "@/lib/ai/script-writer";
import { getCurrentUser } from "@/lib/auth";
import { IMAGE_CREDIT_COST, MAX_PROJECT_CHARACTERS, SCRIPT_LENGTHS, type AspectRatio, type Genre, type Language } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Character } from "@/lib/models/Character";
import { Project } from "@/lib/models/Project";
import { User } from "@/lib/models/User";
import { generateSceneKeyframe, keyframeKey } from "@/lib/script/keyframes";
import { stripFormat } from "@/lib/script/prompts";
import { projectFileKey } from "@/lib/render/render";
import { removeFile, removeFolder } from "@/lib/storage";
import { voiceKey } from "@/lib/voice/scene-voices";

export type ActionState = { ok?: string; error?: string } | undefined;

/** Loads a project (plain object) only if it belongs to the signed-in user. */
async function ownProject(projectId: string) {
  const user = await getCurrentUser();
  if (!isValidObjectId(projectId)) return null;
  await connectDB();
  const project = await Project.findOne({ _id: projectId, userId: user.id }).lean();
  return project ? { user, project, id: String(project._id) } : null;
}

export async function setProjectCharacters(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned) return { error: "Project not found." };

  const ids = [...new Set(formData.getAll("characterIds").map(String))].filter(isValidObjectId);
  if (ids.length > MAX_PROJECT_CHARACTERS) return { error: `Pick at most ${MAX_PROJECT_CHARACTERS} characters.` };

  // Only the user's own characters, in the order they were ticked.
  const mine = await Character.find({ _id: { $in: ids }, userId: owned.user.id }, { _id: 1 }).lean();
  const allowed = new Set(mine.map((c) => String(c._id)));
  await Project.updateOne({ _id: owned.id }, { $set: { characterIds: ids.filter((id) => allowed.has(id)) } });

  revalidatePath(`/projects/${owned.id}`);
  return { ok: allowed.size ? `${allowed.size} character${allowed.size === 1 ? "" : "s"} saved.` : "Cast cleared." };
}

const scriptRequestSchema = z.object({
  targetSeconds: z.coerce.number().refine((n) => SCRIPT_LENGTHS.some((l) => l.value === n), "Pick a length"),
  instructions: z.string().trim().max(1000).optional().default(""),
});

export async function generateScript(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned) return { error: "Project not found." };
  const parsed = scriptRequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const { project, user } = owned;
  const characters = await Character.find({ _id: { $in: project.characterIds }, userId: user.id }, { name: 1, dnaPrompt: 1 }).lean();
  const byId = new Map(characters.map((c) => [String(c._id), c]));
  const cast = (project.characterIds ?? []).map((id) => byId.get(String(id))).filter((c) => !!c);

  try {
    const script = await writeScript({
      title: project.title,
      idea: project.idea ?? "",
      genre: project.genre as Genre,
      language: project.language as Language,
      aspectRatio: project.aspectRatio as AspectRatio,
      targetSeconds: parsed.data.targetSeconds,
      instructions: parsed.data.instructions,
      characters: cast.map((c) => ({ name: c!.name, look: dnaForScene(c!.dnaPrompt) })),
    });
    await Project.updateOne(
      { _id: owned.id },
      {
        $set: {
          targetSeconds: parsed.data.targetSeconds,
          status: project.status === "draft" ? "scripting" : project.status,
          script: {
            ...script,
            scenes: script.scenes.map((s) => ({ ...s, visual: stripFormat(s.visual) })),
            instructions: parsed.data.instructions,
            generatedAt: new Date(),
          },
        },
      },
      { runValidators: true },
    );
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Script generation failed." };
  }
  // The old scenes are gone, so their keyframes, clips and voices are too.
  await Promise.all(["keyframes", "clips", "voice"].map((kind) => removeFolder(`projects/${owned.id}/${kind}`)));

  revalidatePath(`/projects/${owned.id}`);
  revalidatePath("/projects");
  return { ok: "Script ready." };
}

const sceneSchema = z.object({
  durationSec: z.coerce.number().min(2, "At least 2 seconds").max(10, "At most 10 seconds"),
  visual: z.string().trim().min(5, "Describe the shot").max(1500),
  camera: z.string().trim().max(300).optional().default(""),
  motion: z.string().trim().max(800).optional().default(""),
  dialogue: z.string().max(3000).optional().default(""),
});

/** Parses "Speaker: line" per row. A row without a colon is spoken by the Narrator. */
function parseDialogue(text: string) {
  return text
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const i = row.indexOf(":");
      return i > 0 && i < 40
        ? { speaker: row.slice(0, i).trim(), line: row.slice(i + 1).trim() }
        : { speaker: "Narrator", line: row };
    })
    .filter((d) => d.line);
}

export async function updateScene(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned?.project.script) return { error: "Script not found." };
  const parsed = sceneSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const sceneId = String(formData.get("sceneId") ?? "");
  if (!isValidObjectId(sceneId)) return { error: "Scene not found." };

  const { visual, camera, motion, durationSec } = parsed.data;
  const res = await Project.updateOne(
    { _id: owned.id, "script.scenes._id": sceneId },
    {
      $set: {
        "script.scenes.$.visual": visual,
        "script.scenes.$.camera": camera,
        "script.scenes.$.motion": motion,
        "script.scenes.$.durationSec": durationSec,
        "script.scenes.$.dialogue": parseDialogue(parsed.data.dialogue),
        // The dialogue may have changed, so the old AI voice no longer matches.
        "script.scenes.$.voiceFile": null,
        "script.scenes.$.voiceDuration": null,
        "script.scenes.$.voiceLines": [],
      },
    },
    { runValidators: true },
  );
  if (!res.matchedCount) return { error: "Scene not found." };
  const old = owned.project.script.scenes.find((s) => String(s._id) === sceneId);
  if (old?.voiceFile) await removeFile(voiceKey(owned.id, old.voiceFile));

  revalidatePath(`/projects/${owned.id}`);
  return { ok: "Scene saved." };
}

export async function deleteScene(formData: FormData) {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned?.project.script) return;
  const sceneId = String(formData.get("sceneId") ?? "");
  if (!isValidObjectId(sceneId)) return;
  const scene = owned.project.script.scenes.find((s) => String(s._id) === sceneId);
  await Project.updateOne({ _id: owned.id }, { $pull: { "script.scenes": { _id: sceneId } } });
  if (scene?.keyframeFile) await removeFile(keyframeKey(owned.id, scene.keyframeFile));
  if (scene?.clipFile) await removeFile(projectFileKey(owned.id, "clips", scene.clipFile));
  if (scene?.voiceFile) await removeFile(voiceKey(owned.id, scene.voiceFile));
  revalidatePath(`/projects/${owned.id}`);
}

export async function generateKeyframe(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  const projectId = String(formData.get("projectId") ?? "");
  const result = await generateSceneKeyframe(user.id, projectId, String(formData.get("sceneId") ?? ""));
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/", "layout"); // credits in the sidebar
  return result.ok ? { ok: "Keyframe ready." } : { error: result.error };
}

/** Makes keyframes for every scene that has none yet, a few at a time. */
export async function generateAllKeyframes(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned?.project.script) return { error: "Write a script first." };

  const missing = owned.project.script.scenes.filter((s) => !s.keyframeFile).map((s) => String(s._id));
  if (!missing.length) return { ok: "Every scene already has a keyframe." };
  // Check up front so we don't start a batch that can only half finish; each keyframe still charges atomically.
  const balance = (await User.findById(owned.user.id, { credits: 1 }).lean())?.credits ?? 0;
  if (balance < missing.length * IMAGE_CREDIT_COST) {
    return { error: `Not enough credits: ${missing.length} keyframes need ${missing.length * IMAGE_CREDIT_COST}, you have ${balance}.` };
  }

  const errors: string[] = [];
  let made = 0;
  const queue = [...missing];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      const r = await generateSceneKeyframe(owned.user.id, owned.id, id);
      if (r.ok) made++;
      else errors.push(r.error);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, missing.length) }, worker));

  revalidatePath(`/projects/${owned.id}`);
  revalidatePath("/", "layout");
  if (!made) return { error: errors[0] ?? "Keyframe generation failed." };
  return errors.length
    ? { ok: `${made} keyframes made.`, error: `${errors.length} failed (credits refunded): ${errors[0]}` }
    : { ok: `${made} keyframe${made === 1 ? "" : "s"} made.` };
}
