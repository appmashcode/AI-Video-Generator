import "server-only";
import { z } from "zod";
import { GENRES, LANGUAGES, labelOf, type AspectRatio, type Genre, type Language } from "../constants";
import { textAI } from "./text";

/** A cast member: name, the part they play, and their look (empty = AI designs one). */
export type ScriptCharacter = { name: string; look: string; role?: string; about?: string };

export type ScriptRequest = {
  title: string;
  idea: string;
  genre: Genre;
  language: Language;
  aspectRatio: AspectRatio;
  targetSeconds: number;
  characters: ScriptCharacter[];
  instructions?: string;
};

const sceneSchema = z.object({
  durationSec: z.coerce.number().min(2).max(10).catch(5),
  visual: z.string().trim().min(5),
  camera: z.string().trim().catch(""),
  motion: z.string().trim().catch(""),
  place: z.string().trim().catch(""),
  dialogue: z
    .array(z.object({ speaker: z.string().trim().min(1), line: z.string().trim().min(1) }))
    .catch([]),
});

const scriptSchema = z.object({
  title: z.string().trim().min(1),
  logline: z.string().trim().catch(""),
  characters: z
    .array(z.object({ name: z.string().trim().min(1), look: z.string().trim().min(3) }))
    .max(8)
    .catch([]),
  world: z.string().trim().catch(""),
  scenes: z.array(sceneSchema).min(1).max(20),
});

export type GeneratedScript = z.infer<typeof scriptSchema>;

const LANGUAGE_NOTES: Record<Language, string> = {
  "roman-urdu": "Roman Urdu: everyday Urdu written in English letters, the way people text (e.g. \"Yeh kya ho raha hai?\")",
  urdu: "Urdu in Urdu script",
  hindi: "Hindi in Devanagari script",
  english: "simple, natural English",
};

function systemPrompt(req: ScriptRequest) {
  const names = req.characters.map((c) => c.name);
  return `You write and direct viral AI-animated short videos for YouTube Shorts, Instagram Reels and TikTok.
Write a script that an AI video model can animate one shot at a time.

Rules:
- Total length about ${req.targetSeconds} seconds. Each scene is ONE shot of 3 to 8 seconds (an AI clip), so use about ${Math.max(2, Math.round(req.targetSeconds / 5))} scenes.
- Hook the viewer in the first 2 seconds. End with a clear payoff, twist or punchline.
- Each scene has one clear, simple action that can be animated from a single image. No on-screen text, no complex multi-step action, no big crowds.
- "visual", "camera" and "motion" are in English. "visual" describes the shot: who is there, where, what they do, expressions, lighting. Refer to main characters by their exact names.
- "motion" describes only what moves during the clip (body, face, objects, background).
- "camera" is a short shot type and movement, e.g. "low-angle medium shot, slow push in".
- Dialogue is in ${LANGUAGE_NOTES[req.language]}. Keep lines short so they fit the scene (about 2.5 words per second). Scenes may have no dialogue.
- "speaker" is a main character's exact name, "Narrator", or a short label for a minor role (e.g. "Guard").
${names.length ? `- The cast is fixed (given below with their parts): ${names.join(", ")}. Use EVERY one of them with their exact names, and build the story around their parts and relations (the hero drives the story, the villain causes the trouble, side roles help or get in the way). Do not add other named characters; a few unnamed extras (e.g. "Guard") are fine.` : "- There are no fixed characters: invent a small original cast and describe each one clearly in every scene they appear in."}
- "characters" lists EVERY character who appears on screen (not the Narrator), with a fixed "look" in English that an image model can draw the same way in every shot: species or kind (e.g. "fat orange tabby cat", "young South Asian man"), body, colours, clothes, accessories and one distinctive detail, in one or two sentences. For cast members with a given look, copy it; for the others, design a look that fits their part (e.g. a greedy wife, a sneaky thief, a very rich man). Never change a character's species or outfit between scenes.
- In every scene's "visual", refer to characters by these exact names.
- No readable writing in any shot: no signs, documents, captions, labels or numbers on screens (image models cannot write). Show it with expressions, objects and colours instead (e.g. "a laptop screen full of rising green charts").
- Keep the story in one or two places when you can, so the shots look like one video.
- "world" (English, one or two sentences) fixes how the video looks everywhere: the main place or places, time of day, weather, the colour mood, and props that come back (e.g. "A cramped old-city kitchen at night, warm yellow bulb light, steel pots and a red gas cylinder; later the narrow street outside, wet after rain").
- Every scene has a "place": a short English label of where it happens (e.g. "Aloo's kitchen, night"). Scenes in the same place repeat the exact same label, word for word.
- The story is one continuous chain. Each scene follows from the one before it (cause and effect), and every scene knows what already happened: a prop, a mess or an injury from an earlier scene is still there, nobody changes clothes, and the time of day or place only changes when the story moves on.
- Each "visual" names the place and only the characters on screen in that shot. Nothing unrelated: no random animals, objects, people or places that the story does not need.
- Everything must be original: no real people, celebrities, brands, or existing copyrighted characters.
- Keep it suitable for YouTube: no sexual content, no gore, no hate. A "Mature" genre means adult themes and humour, never explicit.
- Compose every shot for a ${req.aspectRatio} frame, but never write the aspect ratio or \"vertical\" in the text.

Reply with JSON only:
{"title": string, "logline": string, "characters": [{"name": string, "look": string}], "world": string, "scenes": [{"durationSec": number, "place": string, "visual": string, "camera": string, "motion": string, "dialogue": [{"speaker": string, "line": string}]}]}`;
}

function userPrompt(req: ScriptRequest) {
  return [
    `Video title: ${req.title}`,
    `Genre: ${labelOf(GENRES, req.genre)}`,
    `Dialogue language: ${labelOf(LANGUAGES, req.language)}`,
    req.idea ? `Idea: ${req.idea}` : "Idea: none given, come up with a fun one that fits the title and genre.",
    req.characters.length
      ? `Cast:\n${req.characters
          .map((c) => {
            const part = [c.role, c.about].filter(Boolean).join(", ");
            return `- ${c.name}${part ? ` (${part})` : ""}. Look: ${c.look || "not given, design one that fits"}`;
          })
          .join("\n")}`
      : "",
    req.instructions ? `Extra instructions from the creator: ${req.instructions}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Asks the text AI for a script. Retries once only when the reply is malformed JSON; a timeout or
 * network error is not retried, because the text provider already falls back to its second model.
 */
export async function writeScript(req: ScriptRequest): Promise<GeneratedScript> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw: string;
    try {
      raw = await textAI.generate(userPrompt(req), { system: systemPrompt(req), json: true, timeoutMs: 45_000 });
    } catch (error) {
      lastError = error;
      break;
    }
    try {
      const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/g, "");
      return scriptSchema.parse(JSON.parse(cleaned));
    } catch (error) {
      lastError = error;
    }
  }
  const message = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`The AI could not write a script right now (${message.slice(0, 160)}). Please try again.`);
}
