import "server-only";
import { z } from "zod";
import { GENRES, LANGUAGES, labelOf, type AspectRatio, type Genre, type Language } from "../constants";
import { cleanSounds, soundMenu } from "../sfx/sounds";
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

/** What each scene does for the story, in order: grab, set up, raise the stakes, turn, pay off. */
export const BEATS = ["hook", "setup", "build", "twist", "payoff"] as const;
export type Beat = (typeof BEATS)[number];

const sceneSchema = z
  .object({
  durationSec: z.coerce.number().min(2).max(10).catch(5),
  beat: z
    .string()
    .trim()
    .toLowerCase()
    .transform((b) => (BEATS as readonly string[]).includes(b) ? (b as Beat) : "build")
    .catch("build"),
  visual: z.string().trim().min(5),
  camera: z.string().trim().catch(""),
  motion: z.string().trim().catch(""),
  place: z.string().trim().catch(""),
  dialogue: z
    .array(z.object({ speaker: z.string().trim().min(1), line: z.string().trim().min(1) }))
    .catch([]),
  sounds: z.array(z.object({ sound: z.unknown(), at: z.unknown() }).partial()).catch([]),
  })
  // Only known sounds, one of each, with spot times inside the scene.
  .transform((s) => ({ ...s, sounds: cleanSounds(s.sounds, s.durationSec) }));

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
  "roman-urdu":
    'Roman Urdu: everyday Pakistani Urdu written in English letters, the way people really talk and text (e.g. "Abay yaar, yeh kya scene hai?", "Chal nikal yahan se!"). Desi flavour, natural slang, no formal or bookish words. Use Pakistani exclamations (Ya Allah, Uff, Hai, Arey yaar, Oye, Shabash), never Hindi-only words such as Raam, Bhagwan, Prabhu, Namaste or Dhanyavaad',
  urdu: "Urdu in Urdu script, natural spoken Urdu, not bookish",
  hindi: "Hindi in Devanagari script, natural spoken Hindi",
  english: "simple, natural spoken English",
};

/** How each genre should feel, so the writer aims for the right kind of payoff. */
const GENRE_CRAFT: Record<Genre, string> = {
  funny:
    "Comedy: build to a big laugh. Use reversal (the tough one gets scared, the small one wins), escalation, a running gag or callback, and the rule of three. Jokes come from character and situation, shown visually, not explained. Land a punchline in the last scene and, if it fits, a quick final gag after it.",
  romantic:
    "Romance: a small, specific moment of longing or awkward charm, a misunderstanding or obstacle, then a sweet or funny payoff. Feelings shown through looks, hands, pauses and small gestures.",
  action:
    "Action / gangster: swagger and tension. A clear threat, a power move, a standoff, a reversal; big entrances, slow-motion moments, strong silhouettes and punchy one-liners. No gore.",
  drama:
    "Drama: one emotional truth. Set up what the character wants or fears, put it at risk, and end on a moment that hits the heart (or a hopeful turn). Quiet details, close-ups on faces.",
  horror:
    "Horror / mystery: dread that builds. Something small and wrong, it gets worse, a fake-out, then the real scare or reveal at the end. Shadows, silence, slow push-ins. Scary, never gory.",
  mature:
    "Mature: adult themes and cheeky adult humour (relationships, money, office life, embarrassment), handled with wit. Never explicit, nothing sexual on screen.",
  custom: "Follow the creator's idea closely and give it a strong hook, rising stakes and a satisfying ending.",
};

function systemPrompt(req: ScriptRequest) {
  const names = req.characters.map((c) => c.name);
  const scenes = Math.max(2, Math.round(req.targetSeconds / 5));
  return `You are a top writer-director of viral AI-animated shorts for YouTube Shorts, Instagram Reels and TikTok, famous for scripts with a killer hook, real characters, sharp dialogue and a payoff people share.
Write a detailed, top-class script that an AI image and video model can make one shot at a time.

STORY
- Total length about ${req.targetSeconds} seconds: about ${scenes} scenes, each ONE shot of 3 to 8 seconds (one AI clip).
- Give every scene a "beat", in this order: "hook" (scene 1), "setup", "build" (one or more, each raising the stakes), "twist", "payoff" (the last scene). Short videos may merge setup into the hook.
- HOOK (scene 1): the first 2 seconds must stop the scroll: a striking image, a surprising action or a bold line, right in the middle of the situation. No slow introductions.
- Every scene must change something: new information, a bigger problem, a reaction, a reversal. If a scene could be cut without losing anything, replace it.
- TWIST: the expected thing does not happen; something smarter, funnier or more surprising does, set up earlier.
- PAYOFF: a clear ending that pays off the hook: punchline, reveal or emotional hit. End strong, never with "and they lived happily".
- ${GENRE_CRAFT[req.genre]}
${names.length ? `- The cast is fixed (given below with their parts): ${names.join(", ")}. Use EVERY one of them with their exact names, and build the story around their parts and relations (the hero drives the story, the villain causes the trouble, side roles help or get in the way). Do not add other named characters; a few unnamed extras (e.g. "Guard") are fine.` : "- There are no fixed characters: invent a small, memorable original cast (2 or 3 characters)."}
- Each main character has a clear want and a distinct personality that shows in what they do and how they talk (one may have a catchphrase that comes back).

DIALOGUE
- Language: ${LANGUAGE_NOTES[req.language]}.
- Short, punchy and in character: every line either gets a laugh, raises the stakes or shows who the character is. No exposition, no describing what we can already see, no generic filler ("Kya baat hai!", "Wow!", "Haan bilkul").
- About 2.5 words per second, so a line fits its scene. Most scenes have one or two lines; a silent reaction scene is fine.
- "speaker" is a main character's exact name, "Narrator", or a short label for a minor role (e.g. "Guard"). Use the Narrator rarely, only when it adds punch.

SHOTS (English)
- "visual": a rich, specific description of the first frame in 2 to 4 sentences (about 35 to 70 words): who is there (exact names) and where; their pose and exact facial expression (e.g. "eyes wide, jaw dropped, sweat on his brow"); the key prop or action; what is in the foreground and background; the light and colour mood (e.g. "warm golden lamp light, deep blue shadows").
- One clear, simple action per shot that can be animated from that single image. No complex multi-step action, no big crowds.
- "motion": what moves during the clip, specific and physical, with timing if useful (e.g. "Sheru Bhai slowly lowers his sunglasses, then his eyebrows shoot up; the kitten's tail flicks once").
- "camera": shot size, angle and movement, e.g. "low-angle medium shot, slow push in". Vary it like a real film: establish the place, go closer for reactions, use a close-up for the big moment.
- No readable writing in any shot: no signs, documents, captions, labels or numbers on screens (image models cannot write). Show it with expressions, objects and colours instead (e.g. "a laptop screen full of rising green charts").

CONTINUITY
- "characters" lists EVERY character who appears on screen (not the Narrator), with a fixed "look" in English that an image model can draw the same way in every shot: species or kind (e.g. "fat orange tabby cat", "young South Asian man"), body, colours, clothes, accessories and one distinctive detail, in one or two sentences. For cast members with a given look, copy it; for the others, design a look that fits their part (e.g. a greedy wife, a sneaky thief, a very rich man). Never change a character's species or outfit between scenes.
- "world" (English, one or two sentences) fixes how the video looks everywhere: the main place or places, time of day, weather, the colour mood, and props that come back (e.g. "A cramped old-city kitchen at night, warm yellow bulb light, steel pots and a red gas cylinder; later the narrow street outside, wet after rain").
- Keep the story in one or two places when you can, so the shots look like one video.
- Every scene has a "place": a short English label of where it happens (e.g. "Aloo's kitchen, night"). Scenes in the same place repeat the exact same label, word for word.
- The story is one continuous chain. Each scene follows from the one before it (cause and effect), and every scene knows what already happened: a prop, a mess or an injury from an earlier scene is still there, nobody changes clothes, and the time of day or place only changes when the story moves on.
- Each "visual" names the place and only the characters on screen in that shot. Never name a character who is off screen, not even in passing: write "the mud puddle", not "Aloo's mud puddle", when Aloo is not in the shot. Nothing unrelated: no random animals, objects, people or places that the story does not need.

SOUND
- Give every scene "sounds": 0 to 3 sound effects that a viewer would really hear in that shot, from the list below, using the exact ids.
- One ambient sound for the place and weather when it has one: rain while it rains (heavy-rain in a storm), traffic on a busy road, crickets at night, sizzle while cooking, crowd at a party. Scenes in the same place and weather keep the same ambient sound, so it carries on across the cut.
- Spot sounds for the key actions and comic beats, with "at" = seconds into the scene when it happens: a thunder clap as he looks up at the sky, a knock before the door opens, a boing or punch when someone falls, a ding when an idea hits, a sad-trombone when the plan fails, dun-dun on a shocking reveal.
- When someone falls, slips or crashes, add the thud of the landing (punch or crash) at the moment they hit the ground.
- At most one musical sting per scene (sad-trombone, dun-dun, magic, applause): two stings at once sound messy.
- Every sound must match the visual and the motion (no rain sound in a dry room, no knock without a door). Do not overdo it: a quiet scene with no spot sound is fine.
${soundMenu()}

RULES
- "title": short and catchy, makes people want to watch. "logline": one sentence with the character, the problem and the twist.
- Everything must be original: no real people, celebrities, brands, or existing copyrighted characters.
- Keep it suitable for YouTube: no sexual content, no gore, no hate. A "Mature" genre means adult themes and humour, never explicit.
- Compose every shot for a ${req.aspectRatio} frame, but never write the aspect ratio or "vertical" in the text.

Reply with JSON only:
{"title": string, "logline": string, "characters": [{"name": string, "look": string}], "world": string, "scenes": [{"beat": "hook" | "setup" | "build" | "twist" | "payoff", "durationSec": number, "place": string, "visual": string, "camera": string, "motion": string, "dialogue": [{"speaker": string, "line": string}], "sounds": [{"sound": string, "at": number}]}]}`;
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
    req.instructions ? `Extra instructions from the creator (follow them): ${req.instructions}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Second pass: a script doctor reads the draft and makes it sharper, funnier and more detailed. */
function doctorPrompt(req: ScriptRequest) {
  return `${systemPrompt(req)}

YOUR JOB NOW: you are the script doctor. You get a first draft of this script. Rewrite it into the best possible version:
- Make the hook stronger and the payoff bigger; make sure each scene raises the stakes and the twist is set up earlier.
- Make every line of dialogue sharper, funnier or more in character, and natural in the dialogue language. Cut filler and exposition.
- Make every "visual" vivid and specific (pose, exact expression, key prop, foreground and background, light and colour), 35 to 70 words, and every "motion" physical and clear.
- Fix any break in continuity (place labels, props, outfits, who is on screen) and anything an image model cannot draw (readable text, crowds, multi-step action).
- Make the "sounds" fit each shot exactly: the right ambient sound for the place and weather in every scene, and spot sounds timed to the action and the jokes.
- Keep the same cast names and their given looks, the same idea, and about the same total length and number of scenes.
Reply with the full improved script as JSON only, in the same format.`;
}

const parse = (raw: string) => scriptSchema.parse(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")));

/** Checks the doctor's version is still the same story: enough scenes, the whole cast, about the same length. */
function stillFits(draft: GeneratedScript, revised: GeneratedScript, req: ScriptRequest) {
  const seconds = (s: GeneratedScript) => s.scenes.reduce((sum, x) => sum + x.durationSec, 0);
  const text = JSON.stringify(revised.scenes).toLowerCase();
  const castKept = req.characters.every((c) => text.includes(c.name.toLowerCase()));
  return castKept && Math.abs(revised.scenes.length - draft.scenes.length) <= 2 && Math.abs(seconds(revised) - seconds(draft)) <= Math.max(10, req.targetSeconds * 0.4);
}

/**
 * Asks the text AI for a script, then lets a "script doctor" pass improve it (hook, dialogue, detail).
 * The draft is retried once only when the reply is malformed JSON; a timeout or network error is not
 * retried, because the text provider already falls back to its second model. If the doctor pass fails
 * or drifts from the story, the draft is used.
 */
export async function writeScript(req: ScriptRequest): Promise<GeneratedScript> {
  let lastError: unknown;
  let draft: GeneratedScript | null = null;
  for (let attempt = 0; attempt < 2 && !draft; attempt++) {
    let raw: string;
    try {
      raw = await textAI.generate(userPrompt(req), { system: systemPrompt(req), json: true, timeoutMs: 60_000 });
    } catch (error) {
      lastError = error;
      break;
    }
    try {
      draft = parse(raw);
    } catch (error) {
      lastError = error;
    }
  }
  if (!draft) {
    const message = lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(`The AI could not write a script right now (${message.slice(0, 160)}). Please try again.`);
  }

  try {
    const raw = await textAI.generate(`${userPrompt(req)}\n\nFirst draft:\n${JSON.stringify(draft)}`, {
      system: doctorPrompt(req),
      json: true,
      timeoutMs: 60_000,
    });
    const revised = parse(raw);
    if (stillFits(draft, revised, req)) return revised;
    console.warn("[script] the polished version drifted from the draft, using the draft");
  } catch (error) {
    console.warn("[script] polish pass skipped:", error instanceof Error ? error.message : error);
  }
  return draft;
}
