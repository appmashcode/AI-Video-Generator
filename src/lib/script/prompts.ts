import "server-only";
import { dnaForScene } from "../ai/character-dna";
import { CHARACTER_STYLES, LANGUAGES, labelOf, type AspectRatio, type CharacterStyle, type Language } from "../constants";

export type PromptCharacter = { name: string; dnaPrompt: string; style: CharacterStyle };
export type PromptScene = {
  durationSec: number;
  visual: string;
  camera: string;
  motion: string;
  dialogue: { speaker: string; line: string }[];
};

const FRAME: Record<AspectRatio, string> = {
  "9:16": "vertical 9:16 frame",
  "16:9": "wide 16:9 frame",
  "1:1": "square 1:1 frame",
};

/** Joins prompt parts as sentences without doubled punctuation. */
const sentences = (parts: (string | false | undefined | null)[]) =>
  parts
    .map((p) => (p || "").trim().replace(/[\s.]+$/, ""))
    .filter(Boolean)
    // A part that already ends a sentence (e.g. a quoted line ending in ?") needs no extra full stop.
    .map((p, i, all) => (i === all.length - 1 ? p : /[.!?]["']?$/.test(p) ? `${p} ` : `${p}. `))
    .join("");

/** The writer sometimes repeats the frame format inside the shot text; the prompt adds it once at the end. */
export const stripFormat = (text: string) => text.replace(/^\s*(vertical|horizontal|wide|square)?\s*\(?\d{1,2}:\d{1,2}\)?\s*(frame|shot|video)?[.,:]?\s*/i, "");

const mentions = (scene: PromptScene, name: string) => {
  const n = name.toLowerCase();
  return scene.visual.toLowerCase().includes(n) || scene.dialogue.some((d) => d.speaker.toLowerCase() === n);
};

/** Characters that appear in a scene, in project order. */
export function charactersInScene(scene: PromptScene, characters: PromptCharacter[]) {
  return characters.filter((c) => mentions(scene, c.name));
}

/**
 * Prompt for the scene's first frame (keyframe image). Character looks come from their DNA,
 * so the same description is repeated in every scene and the character stays consistent.
 */
const stylePrompt = (style: string | undefined) => CHARACTER_STYLES.find((s) => s.value === style)?.prompt ?? CHARACTER_STYLES[0].prompt;

export function buildImagePrompt(
  scene: PromptScene,
  characters: PromptCharacter[],
  aspectRatio: AspectRatio,
  projectStyle?: string,
  extras: { name: string; look: string }[] = [],
) {
  const cast = charactersInScene(scene, characters);
  const others = extrasInScene(scene, extras, characters);
  const style = stylePrompt((cast[0] ?? characters[0])?.style ?? projectStyle);
  return sentences([
    stripFormat(scene.visual),
    ...cast.map((c) => `${c.name} looks exactly like this: ${dnaForScene(c.dnaPrompt)}`),
    ...others.map((c) => `${c.name} looks exactly like this: ${c.look}`),
    scene.camera && `Camera: ${scene.camera}`,
    `${style}, ${FRAME[aspectRatio]}, cinematic lighting, highly detailed, no text, no watermark`,
  ]);
}

/** Characters the script writer invented (not saved characters) that appear in this scene. */
export function extrasInScene(scene: PromptScene, extras: { name: string; look: string }[], saved: { name: string }[]) {
  const taken = new Set(saved.map((c) => c.name.toLowerCase()));
  return extras.filter((c) => !taken.has(c.name.toLowerCase()) && mentions(scene, c.name));
}

/** Prompt for image-to-video tools (Kling, Dreamina, Veo...), used together with the keyframe image. */
export function buildVideoPrompt(scene: PromptScene, language: Language) {
  const lines = scene.dialogue.map((d) => `${d.speaker} says in ${labelOf(LANGUAGES, language)}: "${d.line}"`);
  return sentences([
    stripFormat(scene.motion || scene.visual),
    scene.camera && `Camera: ${scene.camera}`,
    ...lines,
    "Keep every character's face, outfit and colours exactly as in the image",
    `${scene.durationSec} seconds`,
  ]);
}

/** Output size of a keyframe for each format (multiples of 16, about 0.6 megapixels). */
export const KEYFRAME_SIZE: Record<AspectRatio, { width: number; height: number }> = {
  "9:16": { width: 576, height: 1024 },
  "16:9": { width: 1024, height: 576 },
  "1:1": { width: 832, height: 832 },
};

/**
 * Prompt for a keyframe made with reference images. `cast` must be in the same order as the
 * reference images, so "reference image 1" is cast[0].
 */
export function buildKeyframePrompt(
  scene: PromptScene,
  cast: PromptCharacter[],
  aspectRatio: AspectRatio,
  projectStyle?: string,
  options: {
    /** Characters without a reference picture: their fixed look from the script. */
    described?: { name: string; look: string }[];
    /** An earlier keyframe of this video, passed as the last reference image, and who it shows. */
    continuity?: { names: string[] } | null;
  } = {},
) {
  const style = stylePrompt(cast[0]?.style ?? projectStyle);
  const described = options.described ?? [];
  const refIndex = cast.length + 1;
  const names = options.continuity?.names ?? [];
  return sentences([
    stripFormat(scene.visual),
    ...cast.map(
      (c, i) => `${c.name} is the character in reference image ${i + 1}: keep exactly the same face, head, colours, outfit and accessories`,
    ),
    ...described.map((c) => `${c.name} looks exactly like this: ${c.look}`),
    options.continuity &&
      `Reference image ${refIndex} is an earlier shot of this same video: use the same art style and colours${
        names.length ? `, and draw ${names.join(" and ")} exactly as they look there` : ""
      }. Follow this shot's description for the place, pose and action`,
    cast.length + described.length > 1 && "Each character appears only once",
    scene.camera && `Camera: ${scene.camera}`,
    `${style}, ${FRAME[aspectRatio]}, cinematic lighting, highly detailed, no text, no letters, no writing, no watermark`,
  ]);
}
