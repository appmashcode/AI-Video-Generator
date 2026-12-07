import "server-only";
import { storyLook } from "../ai/character-dna";
import { CHARACTER_STYLES, LANGUAGES, labelOf, type AspectRatio, type CharacterStyle, type Language } from "../constants";

export type PromptCharacter = { name: string; dnaPrompt: string; style: CharacterStyle };
export type PromptScene = {
  durationSec: number;
  visual: string;
  camera: string;
  motion: string;
  /** Where the shot happens (the same words in every scene set there). */
  place?: string;
  dialogue: { speaker: string; line: string }[];
};

/** The place line of a prompt, unless the shot text already says it. */
const placeLine = (scene: PromptScene) => {
  const place = scene.place?.trim();
  return place && !scene.visual.toLowerCase().includes(place.toLowerCase()) ? `Place: ${place}` : "";
};

/** The story's world (main places, light, colours, props), so every shot looks like one video. */
const worldLine = (world?: string) => (world?.trim() ? `Look of the whole video, for its colours, light and props (draw only this shot's place): ${world.trim()}` : "");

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

/**
 * The one art style of a whole video: the lead character's (first in the cast), else the project's.
 * Every shot uses it, so a scene with only a side character drawn in another style still matches.
 */
export const videoStyle = (characters: { style?: string }[], projectStyle?: string) => characters[0]?.style ?? projectStyle;

/** Tells the image model to redraw characters whose own pictures use another style. */
const sameStyleLine = (cast: PromptCharacter[], style: string | undefined) =>
  cast.some((c) => c.style !== style) && "Draw every character in this one art style, even one whose reference picture is drawn in another style";

export function buildImagePrompt(
  scene: PromptScene,
  characters: PromptCharacter[],
  aspectRatio: AspectRatio,
  projectStyle?: string,
  extras: { name: string; look: string }[] = [],
  world?: string,
) {
  const cast = charactersInScene(scene, characters);
  const others = extrasInScene(scene, extras, characters);
  const style = stylePrompt(videoStyle(characters, projectStyle));
  return sentences([
    stripFormat(scene.visual),
    placeLine(scene),
    ...cast.map((c) => `${c.name} looks exactly like this: ${storyLook(c.dnaPrompt)}`),
    ...others.map((c) => `${c.name} looks exactly like this: ${c.look}`),
    cast.length + others.length > 0 && "No characters or animals beyond the ones this shot describes",
    scene.camera && `Camera: ${scene.camera}`,
    worldLine(world),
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
    "Keep every character's face, outfit and colours exactly as in the image, and keep the same place and lighting",
    "No new characters or animals appear",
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
  /** The video's art style (see videoStyle). */
  style: string | undefined,
  options: {
    /** Characters without a reference picture: their fixed look from the script. */
    described?: { name: string; look: string }[];
    /** An earlier keyframe of this video, passed as the last reference image, who it shows and whether it is the same place. */
    continuity?: { names: string[]; absent?: string[]; samePlace?: boolean } | null;
    /** The story's world (main places, light, colours, props). */
    world?: string;
    /** What an AI check found wrong in the last try, to fix this time. */
    fix?: string[];
    /** How the place looked in the first shot set there, in words. */
    room?: string;
  } = {},
) {
  const look = stylePrompt(style ?? cast[0]?.style);
  const described = options.described ?? [];
  const refIndex = cast.length + 1;
  const names = options.continuity?.names ?? [];
  const fix = options.fix?.length ? `Important, fix these mistakes of an earlier try: ${options.fix.join("; ")}` : "";
  return sentences([
    stripFormat(scene.visual),
    placeLine(scene),
    options.room && `It is the same place as earlier in the video and looks exactly like this, seen from this shot's camera: ${options.room}`,
    fix,
    ...cast.map(
      (c, i) => `${c.name} is the character in reference image ${i + 1}: keep exactly the same face, head, colours, outfit and accessories`,
    ),
    cast.length > 0 && "Characters hold only the things this shot describes, not props from their reference pictures",
    sameStyleLine(cast, style),
    ...described.map((c) => `${c.name} looks exactly like this: ${c.look}`),
    options.continuity &&
      `Reference image ${refIndex} is an earlier shot of this same video: use the same art style and colours${
        names.length ? `, and draw ${names.join(" and ")} exactly as they look there` : ""
      }${
        options.continuity.samePlace
          ? ". It is the same place: keep the same room or location, furniture, props and lighting, seen from this shot's camera. Follow this shot's description for the pose and action"
          : ". Follow this shot's description for the place, pose and action"
      }`,
    !!options.continuity?.absent?.length &&
      `${options.continuity.absent.join(" and ")} ${options.continuity.absent.length > 1 ? "are" : "is"} not in this shot: do not copy ${
        options.continuity.absent.length > 1 ? "them" : "that character"
      } from reference image ${refIndex}`,
    cast.length + described.length > 0 &&
      !/behind|from the back|back view|over (?:the|his|her) shoulder/i.test(`${scene.visual} ${scene.camera}`) &&
      "Show the characters' faces, turned towards the camera or seen from the side, not from behind",
    cast.length + described.length > 1 && "Each character appears only once",
    cast.length + described.length > 0 && "No characters or animals beyond the ones this shot describes",
    scene.camera && `Camera: ${scene.camera}`,
    worldLine(options.world),
    `${look}, ${FRAME[aspectRatio]}, cinematic lighting, highly detailed, no text, no letters, no writing, no watermark`,
  ]);
}
