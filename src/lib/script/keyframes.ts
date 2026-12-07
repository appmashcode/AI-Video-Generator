import "server-only";
import { isValidObjectId } from "mongoose";
import { storyLook } from "../ai/character-dna";
import { keyframeAI, MAX_REFERENCES, REFERENCE_SIZE } from "../ai/image";
import { textAI } from "../ai/text";
import { castNames } from "../cast";
import { EXPRESSIONS, type AspectRatio, type CharacterStyle } from "../constants";
import { connectDB } from "../db";
import { resizeToJpeg } from "../media/resize";
import { Character } from "../models/Character";
import { Project, type SceneDoc } from "../models/Project";
import { loadFile, removeFile, saveFile } from "../storage";
import { checkKeyframe, type ShotBrief } from "./keyframe-check";
import { buildKeyframePrompt, charactersInScene, videoStyle, extrasInScene, KEYFRAME_SIZE, stripFormat, type PromptCharacter, type PromptScene } from "./prompts";

export const keyframeKey = (projectId: string, file: string) => `projects/${projectId}/keyframes/${file}`;

/** `issue` is set when the AI check still found the picture off from its scene after one redo. */
export type KeyframeResult = { ok: true; issue?: string } | { ok: false; error: string };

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

const PLACE = `You describe the place in one frame of an animated video, so a painter can draw the very same place again from another camera angle.
Describe only what does not move: walls and windows (and what is seen through them), the floor (material, colour, pattern), ceiling and lights, the main furniture with its colours, and the light and time of day.
No characters, no actions, no camera words. One or two sentences, at most 60 words, in English. Reply as JSON: {"place": "..."}`;

/** The fixed look of the place in a keyframe, in words. Empty when the AI cannot look right now. */
async function describePlace(image: Buffer) {
  try {
    const small = await resizeToJpeg(image, 512);
    const parsed = JSON.parse(await textAI.generate("Describe the place in this picture.", { system: PLACE, json: true, timeoutMs: 25_000, images: [{ mimeType: "image/jpeg", data: small }] })) as { place?: unknown };
    return typeof parsed.place === "string" ? parsed.place.trim().slice(0, 500) : "";
  } catch (error) {
    console.warn("[keyframes] place description skipped:", error instanceof Error ? error.message : error);
    return "";
  }
}

const CALM = `You rewrite one shot description of a family-friendly cartoon for an image model whose safety filter refused it.
Keep the same characters, place, action, mood and camera, in English, about the same length.
Use calm, plain words: nothing that could read as violence, injury, bodily fluids or anything adult.
Keep every character fully dressed, and leave out clothes being taken off, wrung out, torn or soaked through. Reply as JSON: {"visual": "..."}`;

/** The shot in calmer words, for a second try after a safety refusal. Falls back to the original. */
async function calmerVisual(visual: string) {
  try {
    const parsed = JSON.parse(await textAI.generate(visual, { system: CALM, json: true, timeoutMs: 25_000 })) as { visual?: unknown };
    return typeof parsed.visual === "string" && parsed.visual.trim().length > 20 ? parsed.visual.trim() : visual;
  } catch {
    return visual;
  }
}

/**
 * Makes the first-frame image of one scene, using the characters' main looks as references and the
 * story so far (its world, the place, an earlier shot) to keep it in the same video. An AI check then
 * looks at the picture; if it does not fit the scene, it is drawn once more with the problems to fix.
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
    const view = (s: SceneDoc): PromptScene => ({ durationSec: s.durationSec, visual: s.visual, camera: s.camera, motion: s.motion, place: s.place ?? "", dialogue: s.dialogue ?? [] });
    const inScene = charactersInScene(view(scene), cast) as CastWithImage[];
    const refs = await referenceImages(inScene, `${scene.visual} ${scene.motion ?? ""}`, scene.camera ?? "");
    const aspectRatio = (project.aspectRatio ?? "9:16") as AspectRatio;
    const world = project.script?.world ?? "";

    // Characters the script invented (no saved picture) get their fixed look from the script's cast list,
    // and so do saved characters whose picture could not be used.
    const withRef = new Set(refs.map((r) => r.character.name.toLowerCase()));
    const bible = project.script?.characters ?? [];
    const described = [
      ...extrasInScene(view(scene), bible, cast),
      ...inScene.filter((c) => !withRef.has(c.name.toLowerCase())).map((c) => ({ name: c.name, look: storyLook(c.dnaPrompt) })),
    ];

    // Continuity: an earlier keyframe keeps invented characters, the place and the style the same from
    // shot to shot. Best is the nearest one in the same place with the same characters, then the same
    // place, then the same characters, then simply the nearest.
    const scenes = project.script?.scenes ?? [];
    const index = scenes.findIndex((s: SceneDoc) => String(s._id) === sceneId);
    const here = [...inScene.map((c) => c.name), ...described.map((c) => c.name)];
    const earlier = scenes.slice(0, Math.max(0, index)).filter((s: SceneDoc) => s.keyframeFile).reverse();
    const shared = (s: SceneDoc) => here.filter((n) => s.visual.toLowerCase().includes(n.toLowerCase()) || (s.dialogue ?? []).some((d) => d.speaker.toLowerCase() === n.toLowerCase()));
    const place = (scene.place ?? "").trim().toLowerCase();
    const samePlace = (s: SceneDoc) => !!place && (s.place ?? "").trim().toLowerCase() === place;
    const previous =
      earlier.find((s: SceneDoc) => samePlace(s) && shared(s).length) ??
      earlier.find(samePlace) ??
      earlier.find((s: SceneDoc) => shared(s).length) ??
      earlier[0];
    let continuity: { names: string[]; absent: string[]; samePlace: boolean; ref: Buffer } | null = null;
    if (previous?.keyframeFile && refs.length < MAX_REFERENCES) {
      const img = await loadFile(keyframeKey(projectId, previous.keyframeFile));
      // Saved characters already have their own picture, so only the invented ones are copied from the earlier shot.
      const names = shared(previous).filter((n) => !withRef.has(n.toLowerCase()));
      // Characters of the earlier shot who are not in this one, so the model does not copy them in.
      const everyone = [...cast.map((c) => c.name), ...bible.map((c) => c.name)];
      const inPrevious = (n: string) => previous.visual.toLowerCase().includes(n.toLowerCase()) || (previous.dialogue ?? []).some((d) => d.speaker.toLowerCase() === n.toLowerCase());
      const absent = [...new Set(everyone)].filter((n) => inPrevious(n) && !here.some((h) => h.toLowerCase() === n.toLowerCase()));
      if (img) continuity = { names, absent, samePlace: samePlace(previous), ref: await resizeToJpeg(img, REFERENCE_SIZE) };
    }

    // The place in words, from the first shot set there: a reference picture alone is easily ignored
    // when the camera changes (e.g. a top-down shot of the same room), a description is not.
    const firstHere = [...earlier].reverse().find(samePlace);
    const firstHereImage = firstHere?.keyframeFile ? await loadFile(keyframeKey(projectId, firstHere.keyframeFile)) : null;
    const room = firstHereImage ? await describePlace(firstHereImage) : "";

    const references = [...refs.map((r) => r.ref), ...(continuity ? [continuity.ref] : [])];
    let visual = scene.visual;
    const draw = (fix?: string[]) =>
      keyframeAI.generate(buildKeyframePrompt({ ...view(scene), visual }, refs.map((r) => r.character), aspectRatio, videoStyle(cast, project.style), { described, continuity, world, fix, room }), {
        references,
        ...KEYFRAME_SIZE[aspectRatio],
      });

    // The story around this shot, for the check, with the first shot in the same place.
    const before = index > 0 ? scenes[index - 1] : null;
    const brief: ShotBrief = {
      logline: project.script?.logline ?? "",
      world,
      number: index + 1,
      total: scenes.length,
      previous: before ? stripFormat(before.visual) : null,
      visual: stripFormat(scene.visual),
      place: scene.place ?? "",
      characters: [...inScene.map((c) => ({ name: c.name, look: storyLook(c.dnaPrompt) })), ...described.filter((d) => !inScene.some((c) => c.name === d.name))],
      samePlaceShot: firstHereImage,
      room,
    };

    // Cloudflare's filter checks the finished picture and flags harmless shots now and then, so a
    // refused shot is tried twice more, in calmer words (a new try also draws a new picture).
    const refused = (error: unknown) => error instanceof Error && /safety filter/i.test(error.message);
    let data: Buffer | undefined;
    for (let attempt = 0; !data; attempt++) {
      try {
        ({ data } = await draw());
      } catch (error) {
        if (!refused(error) || attempt >= 2) throw error;
        if (attempt === 0) visual = await calmerVisual(scene.visual);
      }
    }
    let problems = await checkKeyframe(data, brief);
    if (problems.length) {
      // One redo with the problems spelled out. If it cannot be drawn (e.g. today's images are used up), keep the first.
      const retry = await draw(problems).catch(() => null);
      if (retry) {
        const left = await checkKeyframe(retry.data, brief);
        if (left.length <= problems.length) {
          data = retry.data;
          problems = left;
        }
      }
    }
    const issue = problems.length ? problems.map((p) => (/[.!?]$/.test(p) ? p : `${p}.`)).join(" ") : null;

    const file = `${sceneId}-${Date.now()}.jpg`;
    await saveFile(keyframeKey(projectId, file), data);

    const res = await Project.updateOne(
      { _id: projectId, userId, "script.scenes._id": sceneId },
      { $set: { "script.scenes.$.keyframeFile": file, "script.scenes.$.keyframeCheck": issue } },
    );
    if (!res.matchedCount) {
      // The scene was deleted or the script rewritten while we were drawing.
      await removeFile(keyframeKey(projectId, file));
      return { ok: false, error: "The scene changed while the keyframe was being made. Please try again." };
    }
    if (scene.keyframeFile) await removeFile(keyframeKey(projectId, scene.keyframeFile));
    return issue ? { ok: true, issue } : { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Keyframe generation failed." };
  }
}
