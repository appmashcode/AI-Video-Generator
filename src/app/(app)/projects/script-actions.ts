"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dnaForScene } from "@/lib/ai/character-dna";
import { writeScript, type ScriptCharacter } from "@/lib/ai/script-writer";
import { parseCast, roleLabel } from "@/lib/cast";
import { castToSave } from "@/lib/cast-server";
import { getCurrentUser } from "@/lib/auth";
import { SCRIPT_LENGTHS, type AspectRatio, type Genre, type Language } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Character } from "@/lib/models/Character";
import { Project } from "@/lib/models/Project";
import { generateSceneKeyframe, keyframeKey } from "@/lib/script/keyframes";
import { stripFormat } from "@/lib/script/prompts";
import { cleanSounds } from "@/lib/sfx/sounds";
import { projectFileKey } from "@/lib/render/render";
import { removeFile, removeFolder } from "@/lib/storage";
import { characterVoices, looksOf, resolveCast, speakersOf, voiceKey } from "@/lib/voice/scene-voices";

export type ActionState = { ok?: string; error?: string } | undefined;

/** Loads a project (plain object) only if it belongs to the signed-in user. */
async function ownProject(projectId: string) {
  const user = await getCurrentUser();
  if (!isValidObjectId(projectId)) return null;
  await connectDB();
  const project = await Project.findOne({ _id: projectId, userId: user.id }).lean();
  return project ? { user, project, id: String(project._id) } : null;
}

/** Saves the project's cast (who plays which part). The next script is written for it. */
export async function setProjectCast(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned) return { error: "Project not found." };
  const { project, user } = owned;
  const { roles, characterIds } = await castToSave(user.id, parseCast(formData.get("cast")));
  // The part's voice now decides: drop the per-speaker voices saved for these names in the Voices panel.
  const names = new Set(roles.map((r) => r.name.toLowerCase()));
  const voiceCast = (project.voice?.cast ?? []).filter((c) => !names.has(c.speaker.toLowerCase()));
  const script = project.script;
  const scenes = script?.scenes ?? [];
  const before = script ? await voicesFor(user.id, project.characterIds ?? [], project.roles, project.voice?.cast ?? [], script) : "";
  await Project.updateOne({ _id: owned.id }, { $set: { roles, characterIds, "voice.cast": voiceCast } });
  // AI voices made with other voices no longer match.
  if (script && scenes.some((s) => s.voiceFile) && before !== (await voicesFor(user.id, characterIds, roles, voiceCast, script))) {
    await Promise.all(scenes.filter((s) => s.voiceFile).map((s) => removeFile(voiceKey(owned.id, s.voiceFile!))));
    await Project.updateOne({ _id: owned.id }, { $set: { "script.scenes.$[].voiceFile": null, "script.scenes.$[].voiceDuration": null, "script.scenes.$[].voiceLines": [] } });
  }
  revalidatePath(`/projects/${owned.id}`);
  return { ok: roles.length ? `Cast saved (${roles.length}). Write the script again to use it.` : "Cast cleared." };
}

/** Who speaks with which voice, as text (to see whether a change of cast changed any voice). */
async function voicesFor(
  userId: string,
  characterIds: unknown[],
  roles: Parameters<typeof characterVoices>[2],
  saved: { speaker: string; voice: string }[],
  script: Parameters<typeof looksOf>[0] & { scenes: Parameters<typeof speakersOf>[0] },
) {
  const cast = resolveCast(speakersOf(script.scenes), saved, await characterVoices(userId, characterIds, roles), looksOf(script, roles ?? []));
  return JSON.stringify(cast);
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
  // The cast with their parts, under the names they play; attached saved characters bring their look. Older projects only have saved characters.
  const cast: ScriptCharacter[] = project.roles?.length
    ? project.roles.map((r) => {
        const saved = r.characterId ? byId.get(String(r.characterId)) : undefined;
        return { name: r.name, role: roleLabel(r.role), about: r.about ?? "", look: saved ? dnaForScene(saved.dnaPrompt) : "" };
      })
    : (project.characterIds ?? [])
        .map((id) => byId.get(String(id)))
        .filter((c) => !!c)
        .map((c) => ({ name: c!.name, look: dnaForScene(c!.dnaPrompt) }));

  try {
    const script = await writeScript({
      title: project.title,
      idea: project.idea ?? "",
      genre: project.genre as Genre,
      language: project.language as Language,
      aspectRatio: project.aspectRatio as AspectRatio,
      targetSeconds: parsed.data.targetSeconds,
      instructions: parsed.data.instructions,
      characters: cast,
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
  durationSec: z.coerce.number().min(1, "At least 1 second").max(10, "At most 10 seconds"),
  visual: z.string().trim().min(5, "Describe the shot").max(1500),
  camera: z.string().trim().max(300).optional().default(""),
  motion: z.string().trim().max(800).optional().default(""),
  place: z.string().trim().max(200).optional().default(""),
  dialogue: z.string().max(3000).optional().default(""),
  sounds: z.string().max(2000).optional(),
});

/** The scene editor's sound list (JSON); null when the form did not send one. */
function parseSounds(json: string | undefined, durationSec: number) {
  if (json === undefined) return null;
  try {
    const list = JSON.parse(json);
    return cleanSounds(Array.isArray(list) ? list : [], durationSec);
  } catch {
    return [];
  }
}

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

  const { visual, camera, motion, place, durationSec } = parsed.data;
  const sounds = parseSounds(parsed.data.sounds, durationSec);
  const res = await Project.updateOne(
    { _id: owned.id, "script.scenes._id": sceneId },
    {
      $set: {
        "script.scenes.$.visual": visual,
        "script.scenes.$.camera": camera,
        "script.scenes.$.motion": motion,
        "script.scenes.$.place": place,
        "script.scenes.$.durationSec": durationSec,
        "script.scenes.$.dialogue": parseDialogue(parsed.data.dialogue),
        ...(sounds ? { "script.scenes.$.sounds": sounds } : {}),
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
  revalidatePath("/", "layout"); // image usage in the sidebar
  if (!result.ok) return { error: result.error };
  return result.issue ? { ok: "Keyframe ready, but the AI check thinks it may not fit the scene." } : { ok: "Keyframe ready." };
}

/** Makes keyframes for every scene that has none yet, a few at a time. */
export async function generateAllKeyframes(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const owned = await ownProject(String(formData.get("projectId") ?? ""));
  if (!owned?.project.script) return { error: "Write a script first." };

  const missing = owned.project.script.scenes.filter((s) => !s.keyframeFile).map((s) => String(s._id));
  if (!missing.length) return { ok: "Every scene already has a keyframe." };

  const errors: string[] = [];
  let made = 0;
  let off = 0;
  const queue = [...missing];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      const r = await generateSceneKeyframe(owned.user.id, owned.id, id);
      if (r.ok) {
        made++;
        if (r.issue) off++;
      } else errors.push(r.error);
    }
  };
  // In scene order, one at a time: each keyframe uses the one before it to keep characters and places the same.
  await worker();

  revalidatePath(`/projects/${owned.id}`);
  revalidatePath("/", "layout");
  if (!made) return { error: errors[0] ?? "Keyframe generation failed." };
  const note = off ? ` ${off} may not fit ${off === 1 ? "its scene" : "their scenes"}: see the amber note on ${off === 1 ? "it" : "them"}.` : "";
  return errors.length
    ? { ok: `${made} keyframes made.${note}`, error: `${errors.length} failed: ${errors[0]}` }
    : { ok: `${made} keyframe${made === 1 ? "" : "s"} made.${note}` };
}
