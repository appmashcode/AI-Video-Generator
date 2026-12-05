import "server-only";
import { isValidObjectId } from "mongoose";
import { keyframeAI, MAX_REFERENCES, REFERENCE_SIZE } from "../ai/image";
import { castNames } from "../cast";
import { EXPRESSIONS, type AspectRatio, type CharacterStyle } from "../constants";
import { connectDB } from "../db";
import { resizeToJpeg } from "../media/resize";
import { Character } from "../models/Character";
import { Project, type SceneDoc } from "../models/Project";
import { loadFile, removeFile, saveFile } from "../storage";
import { buildKeyframePrompt, charactersInScene, extrasInScene, KEYFRAME_SIZE, type PromptCharacter, type PromptScene } from "./prompts";

export const keyframeKey = (projectId: string, file: string) => `projects/${projectId}/keyframes/${file}`;

export type KeyframeResult = { ok: true } | { ok: false; error: string };

type CastWithImage = PromptCharacter & {
  id: string;
  imageFile: string | null;
  sheet: { kind: string; file: string }[];
  expressions: { kind: string; file: string }[];
};

async function loadCast(userId: string, characterIds: unknown[], names: Map<string, string>): Promise<CastWithImage[]> {
  const docs = await Character.find({ _id: { $in: characterIds }, userId }, { name: 1, dnaPrompt: 1, style: 1, masterFile: 1, images: 1, sheet: 1, expressions: 1 }).lean();
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  return characterIds
    .map((id) => byId.get(String(id)))
    .filter((d): d is (typeof docs)[number] => !!d)
    .map((d) => ({
      id: String(d._id),
      name: names.get(String(d._id)) ?? d.name, // the part it plays in this story
      dnaPrompt: d.dnaPrompt,
      style: (d.style ?? "3d-animated") as CharacterStyle,
      imageFile: d.masterFile ?? d.images?.at(-1)?.file ?? null,
      sheet: (d.sheet ?? []).filter((e) => e.kind && e.file) as { kind: string; file: string }[],
      expressions: (d.expressions ?? []).filter((e) => e.kind && e.file) as { kind: string; file: string }[],
    }));
}

/**
 * The best reference picture of a character for this shot: the matching expression when the scene
 * describes one (e.g. "terrified"), the close-up for close-up shots, otherwise the main look.
 */
function pickReference(c: CastWithImage, sceneText: string, camera: string) {
  // Leave the character's own name out, so a name like "Leo Boss" can't look like a mood word.
  const text = sceneText.split(c.name).join(" ");
  const mood = EXPRESSIONS.find((e) => e.match.test(text) && c.expressions.some((x) => x.kind === e.value));
  if (mood) return c.expressions.find((x) => x.kind === mood.value)!.file;
  const closeup = /close[- ]?up|extreme close/i.test(camera) ? c.sheet.find((x) => x.kind === "closeup") : undefined;
  return closeup?.file ?? c.imageFile;
}

/** Small JPEG copies of each character's best reference, in cast order. Characters without an image are dropped. */
async function referenceImages(cast: CastWithImage[], sceneText = "", camera = "") {
  const withRefs: { character: CastWithImage; ref: Buffer }[] = [];
  for (const character of cast.slice(0, MAX_REFERENCES)) {
    const file = pickReference(character, sceneText, camera);
    if (!file) continue;
    const original = await loadFile(`characters/${character.id}/${file}`);
    if (original) withRefs.push({ character, ref: await resizeToJpeg(original, REFERENCE_SIZE) });
  }
  return withRefs;
}

/**
 * Makes the first-frame image of one scene, using the characters' main looks as references.
 * Checks that the project belongs to the user.
 */
export async function generateSceneKeyframe(userId: string, projectId: string, sceneId: string): Promise<KeyframeResult> {
  if (!isValidObjectId(projectId) || !isValidObjectId(sceneId)) return { ok: false, error: "Scene not found." };
  await connectDB();
  const project = await Project.findOne({ _id: projectId, userId }, { aspectRatio: 1, characterIds: 1, roles: 1, script: 1, style: 1 }).lean();
  const scene = project?.script?.scenes?.find((s: SceneDoc) => String(s._id) === sceneId);
  if (!project || !scene) return { ok: false, error: "Scene not found." };

  try {
    const cast = await loadCast(userId, project.characterIds ?? [], castNames(project.roles));
    const view = (s: SceneDoc): PromptScene => ({ durationSec: s.durationSec, visual: s.visual, camera: s.camera, motion: s.motion, dialogue: s.dialogue ?? [] });
    const inScene = charactersInScene(view(scene), cast) as CastWithImage[];
    const refs = await referenceImages(inScene, `${scene.visual} ${scene.motion ?? ""}`, scene.camera ?? "");
    const aspectRatio = (project.aspectRatio ?? "9:16") as AspectRatio;

    // Characters the script invented (no saved picture) get their fixed look from the script's cast list,
    // and so do saved characters whose picture could not be used.
    const withRef = new Set(refs.map((r) => r.character.name.toLowerCase()));
    const bible = project.script?.characters ?? [];
    const described = [
      ...extrasInScene(view(scene), bible, cast),
      ...inScene.filter((c) => !withRef.has(c.name.toLowerCase())).map((c) => ({ name: c.name, look: c.dnaPrompt })),
    ];

    // Continuity: the nearest earlier keyframe, preferably one showing the same characters, keeps
    // invented characters, the place and the style the same from shot to shot.
    const scenes = project.script?.scenes ?? [];
    const index = scenes.findIndex((s: SceneDoc) => String(s._id) === sceneId);
    const here = [...inScene.map((c) => c.name), ...described.map((c) => c.name)];
    const earlier = scenes.slice(0, Math.max(0, index)).filter((s: SceneDoc) => s.keyframeFile).reverse();
    const shared = (s: SceneDoc) => here.filter((n) => s.visual.toLowerCase().includes(n.toLowerCase()) || (s.dialogue ?? []).some((d) => d.speaker.toLowerCase() === n.toLowerCase()));
    const previous = earlier.find((s: SceneDoc) => shared(s).length) ?? earlier[0];
    let continuity: { names: string[]; ref: Buffer } | null = null;
    if (previous?.keyframeFile && refs.length < MAX_REFERENCES) {
      const img = await loadFile(keyframeKey(projectId, previous.keyframeFile));
      // Saved characters already have their own picture, so only the invented ones are copied from the earlier shot.
      const names = shared(previous).filter((n) => !withRef.has(n.toLowerCase()));
      if (img) continuity = { names, ref: await resizeToJpeg(img, REFERENCE_SIZE) };
    }

    const prompt = buildKeyframePrompt(scene, refs.map((r) => r.character), aspectRatio, project.style, { described, continuity });
    const references = [...refs.map((r) => r.ref), ...(continuity ? [continuity.ref] : [])];
    const { data } = await keyframeAI.generate(prompt, { references, ...KEYFRAME_SIZE[aspectRatio] });
    const file = `${sceneId}-${Date.now()}.jpg`;
    await saveFile(keyframeKey(projectId, file), data);

    const res = await Project.updateOne(
      { _id: projectId, userId, "script.scenes._id": sceneId },
      { $set: { "script.scenes.$.keyframeFile": file } },
    );
    if (!res.matchedCount) {
      // The scene was deleted or the script rewritten while we were drawing.
      await removeFile(keyframeKey(projectId, file));
      return { ok: false, error: "The scene changed while the keyframe was being made. Please try again." };
    }
    if (scene.keyframeFile) await removeFile(keyframeKey(projectId, scene.keyframeFile));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Keyframe generation failed." };
  }
}
