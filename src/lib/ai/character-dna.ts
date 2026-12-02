import "server-only";
import { CHARACTER_STYLES, CHARACTER_TYPES, labelOf, type CharacterStyle, type CharacterType } from "../constants";
import { textAI } from "./text";

export type CharacterInput = {
  name: string;
  description: string;
  type: CharacterType;
  style: CharacterStyle;
  outfit?: string;
  accessories?: string;
  personality?: string;
};

// Every reference image uses the same framing, so looks are easy to compare and reuse.
export const FRAMING = "single character, full body, front view, standing pose, centered, plain light grey studio background, soft cinematic lighting, highly detailed";

const SYSTEM = `You are a character designer for AI-animated short videos.
Turn the user's notes into ONE detailed English prompt for an image model that draws a character reference image.
Rules:
- The notes may be in English, Roman Urdu, Urdu or Hindi. Always write the prompt in English.
- Describe body, face, colors, hair or fur, outfit, accessories, expression and the art style precisely, so the same character can be drawn again.
- Always design an ORIGINAL character. Never name or imitate real people, celebrities, or existing copyrighted or trademarked characters. If the notes reference one, create a clearly different original design inspired by the general idea.
- Keep it family-friendly: no nudity, gore, drugs or weapons pointed at the viewer.
- Do not include the character's name in the prompt.
- At most 90 words. End the prompt with: "${FRAMING}".
Reply as JSON: {"dnaPrompt": "..."}`;

function stylePrompt(style: CharacterStyle) {
  return CHARACTER_STYLES.find((s) => s.value === style)?.prompt ?? "";
}

/** A plain prompt built from the form, used when the text AI is unavailable. */
export function fallbackDna(input: CharacterInput) {
  return [
    labelOf(CHARACTER_TYPES, input.type),
    input.description,
    input.outfit && `wearing ${input.outfit}`,
    input.accessories && `with ${input.accessories}`,
    input.personality && `${input.personality} expression`,
    stylePrompt(input.style),
    FRAMING,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Turns the user's notes into the character's fixed "DNA" prompt. Never throws: falls back to the form text. */
export async function buildCharacterDna(input: CharacterInput): Promise<{ dnaPrompt: string; usedAI: boolean }> {
  const notes = [
    `Character type: ${labelOf(CHARACTER_TYPES, input.type)}`,
    `Art style: ${stylePrompt(input.style)}`,
    `Description: ${input.description}`,
    input.outfit && `Outfit: ${input.outfit}`,
    input.accessories && `Accessories: ${input.accessories}`,
    input.personality && `Personality / vibe: ${input.personality}`,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const raw = await textAI.generate(notes, { system: SYSTEM, json: true, timeoutMs: 25_000 });
    const parsed = JSON.parse(raw) as { dnaPrompt?: unknown };
    if (typeof parsed.dnaPrompt === "string" && parsed.dnaPrompt.trim().length > 20) {
      return { dnaPrompt: parsed.dnaPrompt.trim(), usedAI: true };
    }
  } catch (error) {
    console.warn("[character-dna] text AI failed, using fallback:", error instanceof Error ? error.message : error);
  }
  return { dnaPrompt: fallbackDna(input), usedAI: false };
}

/** The DNA without the reference-sheet framing, for use inside a scene description. */
export function dnaForScene(dnaPrompt: string) {
  return dnaPrompt
    .replace(FRAMING, "")
    .replace(/[\s,.;]+$/, "")
    .trim();
}
