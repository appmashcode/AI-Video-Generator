import "server-only";
import { z } from "zod";
import type { TimedText } from "../ai/transcribe";
import { textAI } from "../ai/text";
import { CHARACTER_STYLES, type AspectRatio } from "../constants";
import { cleanSounds, soundMenu, type SceneSound } from "../sfx/sounds";

/** Scene length limits (seconds). Each scene becomes one image or AI clip. */
const MIN_SCENE = 2;
const TARGET_MAX = 8;
const HARD_MAX = 10;

export type TimedScene = { start: number; end: number; text: string };

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Groups transcript segments into scenes that cover the whole recording with no gaps:
 * each scene ends where the next one starts, so pictures change in time with the voice.
 * Purely arithmetic, so the timing never depends on an AI.
 */
export function scenesFromTranscript(segments: TimedText[], audioDuration: number): TimedScene[] {
  const segs = segments.filter((s) => s.text.trim() && s.end > s.start).sort((a, b) => a.start - b.start);
  if (!segs.length) return [];

  // 1. Merge neighbouring segments until a scene would run past TARGET_MAX.
  const groups: TimedScene[] = [];
  for (const seg of segs) {
    const last = groups.at(-1);
    if (last && seg.end - last.start <= TARGET_MAX) {
      last.end = seg.end;
      last.text = `${last.text} ${seg.text}`.trim();
    } else {
      groups.push({ start: seg.start, end: seg.end, text: seg.text.trim() });
    }
  }

  // 2. Make them continuous: start at 0, each ends where the next starts, the last ends with the audio.
  const end = Math.max(audioDuration, groups.at(-1)!.end);
  groups.forEach((g, i) => {
    g.start = i === 0 ? 0 : groups[i - 1].end;
    g.end = i === groups.length - 1 ? end : groups[i + 1].start;
  });

  // 3. Split scenes that are too long (one long sentence) into equal parts, sharing out the words.
  const split: TimedScene[] = [];
  for (const g of groups) {
    const duration = g.end - g.start;
    if (duration <= HARD_MAX) {
      split.push(g);
      continue;
    }
    const parts = Math.ceil(duration / 7);
    const words = g.text.split(/\s+/);
    for (let i = 0; i < parts; i++) {
      split.push({
        start: g.start + (duration * i) / parts,
        end: g.start + (duration * (i + 1)) / parts,
        text: words.slice(Math.floor((words.length * i) / parts), Math.floor((words.length * (i + 1)) / parts)).join(" "),
      });
    }
  }

  // 4. Fold scenes that are too short into a neighbour.
  const merged: TimedScene[] = [];
  for (const s of split) {
    const last = merged.at(-1);
    if (last && (s.end - s.start < MIN_SCENE || last.end - last.start < MIN_SCENE) && s.end - last.start <= HARD_MAX) {
      last.end = s.end;
      last.text = `${last.text} ${s.text}`.trim();
    } else {
      merged.push({ ...s });
    }
  }
  return merged.map((s) => ({ start: round(s.start), end: round(s.end), text: s.text }));
}

const visualsSchema = z.object({
  title: z.string().trim().min(1).catch("Voice video"),
  logline: z.string().trim().catch(""),
  world: z.string().trim().catch(""),
  scenes: z.array(
    z.object({
      visual: z.string().trim().min(5),
      camera: z.string().trim().catch(""),
      motion: z.string().trim().catch(""),
      place: z.string().trim().catch(""),
      sounds: z.array(z.object({ sound: z.unknown(), at: z.unknown() }).partial()).catch([]),
    }),
  ),
});

export type SceneVisual = { visual: string; camera: string; motion: string; place: string; sounds: SceneSound[] };

/**
 * Asks the text AI what to show while each part of the voiceover plays.
 * Falls back to a simple description per scene if the AI is unavailable or returns the wrong count.
 */
export async function planVisuals(
  scenes: TimedScene[],
  options: { characters: { name: string; look: string }[]; style: string; aspectRatio: AspectRatio },
): Promise<{ title: string; logline: string; world: string; visuals: SceneVisual[] }> {
  const style = CHARACTER_STYLES.find((s) => s.value === options.style)?.label ?? "3D animated movie";
  const system = `You storyboard short vertical videos made from a voiceover (YouTube Shorts, Reels, TikTok).
For every numbered part of the voiceover, describe ONE shot that illustrates what is being said while it plays.
Rules:
- Write in English, even if the voiceover is in Roman Urdu, Urdu or Hindi.
- "visual": who or what is in the shot, where, what happens, mood and lighting. One clear, simple moment an image or AI video model can draw. No text or words on screen.
- "camera": short shot type and movement, e.g. "close-up, slow push in". "motion": what moves during the shot.
${options.characters.length ? `- Main characters: ${options.characters.map((c) => c.name).join(", ")}. Put one in a shot when it fits the words, using the exact name.` : "- There are no fixed characters; invent simple, consistent visuals."}
- "world" (one or two sentences) fixes the look of the whole video: the main places, time of day, colour mood and props that come back.
- Every scene has a "place": a short label of where it happens; shots in the same place repeat the exact same label, word for word.
- The shots tell one connected story in order: each one follows from the one before, and nothing unrelated to the words appears (no random animals, objects, people or places).
- Keep a consistent world and look across shots (art style: ${style}, frame: ${options.aspectRatio}), but never write the art style, "3D", the frame or the aspect ratio in the text; they are added later.
- "sounds": 0 to 3 sound effects a viewer would hear in that shot, with the exact ids below. An ambient one for the place and weather (rain while it rains, traffic on a road; the same one for shots in the same place), and spot ones for key moments with "at" = seconds into the shot. They must match the visual; a quiet shot is fine.
${soundMenu()}
- Original content only: no real people, celebrities, brands or copyrighted characters. YouTube-safe.
- Return exactly ${scenes.length} scenes, in order.
Reply as JSON: {"title": string, "logline": string, "world": string, "scenes": [{"place": string, "visual": string, "camera": string, "motion": string, "sounds": [{"sound": string, "at": number}]}]}`;
  const prompt = [
    options.characters.length ? `Characters:\n${options.characters.map((c) => `- ${c.name}: ${c.look}`).join("\n")}` : "",
    `Voiceover parts:\n${scenes.map((s, i) => `${i + 1}. (${(s.end - s.start).toFixed(1)}s) ${s.text}`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const raw = await textAI.generate(prompt, { system, json: true, timeoutMs: 45_000 });
    const parsed = visualsSchema.parse(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")));
    if (parsed.scenes.length === scenes.length) {
      return {
        title: parsed.title,
        logline: parsed.logline,
        world: parsed.world,
        visuals: parsed.scenes.map((v, i) => ({ ...v, sounds: cleanSounds(v.sounds, scenes[i].end - scenes[i].start) })),
      };
    }
    console.warn(`[voice-to-video] AI returned ${parsed.scenes.length} visuals for ${scenes.length} scenes, using fallback`);
  } catch (error) {
    console.warn("[voice-to-video] visual planning failed, using fallback:", error instanceof Error ? error.message : error);
  }
  return {
    title: "Voice video",
    logline: "",
    world: "",
    visuals: scenes.map((s) => ({ visual: `A cinematic scene that illustrates: ${s.text}`, camera: "medium shot, slow push in", motion: "gentle movement", place: "", sounds: [] })),
  };
}
