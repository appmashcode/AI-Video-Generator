"use server";

import { z } from "zod";
import { textAI } from "@/lib/ai/text";
import { getCurrentUser } from "@/lib/auth";
import { ASPECT_RATIOS, CHARACTER_STYLES, CHARACTER_TYPES, GENRES, LANGUAGES, labelOf } from "@/lib/constants";

export type SuggestResult<T> = { ok: true; data: T } | { ok: false; error: string };

const projectSchema = z.object({ title: z.string().min(2).max(100), idea: z.string().min(10).max(2000) });

/** Title + idea for a new video, based on the genre, language and format the creator picked. */
export async function suggestProject(input: { genre: string; language: string; aspectRatio: string; title?: string }): Promise<
  SuggestResult<z.infer<typeof projectSchema>>
> {
  await getCurrentUser();
  const language = labelOf(LANGUAGES, input.language);
  try {
    const raw = await textAI.generate(
      [
        `Genre: ${labelOf(GENRES, input.genre)}`,
        `Language of the video: ${language}`,
        `Format: ${labelOf(ASPECT_RATIOS, input.aspectRatio)}`,
        input.title?.trim() ? `Keep close to this title the creator started: ${input.title.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      {
        system: `You come up with ideas for viral AI-animated short videos (YouTube Shorts, Reels, TikTok).
Write a catchy title and a 2-3 sentence idea with a strong hook and a funny or surprising payoff, fitting the genre.
Write both in ${language === "Roman Urdu" ? "Roman Urdu (Urdu in English letters)" : language}. Original characters only, no real people or brands, YouTube-safe; "Mature" means adult themes, never explicit.
Reply as JSON: {"title": string, "idea": string}`,
        json: true,
        timeoutMs: 30_000,
      },
    );
    return { ok: true, data: projectSchema.parse(JSON.parse(raw)) };
  } catch (error) {
    console.warn("[suggest project]", error);
    return { ok: false, error: `The AI could not suggest an idea right now (${reason(error)}). Try again.` };
  }
}

const characterSchema = z.object({
  name: z.string().min(2).max(40),
  description: z.string().min(10).max(1000),
  outfit: z.string().max(200).catch(""),
  accessories: z.string().max(200).catch(""),
  personality: z.string().max(200).catch(""),
});

/** A new original character, based on the type and art style the creator picked. */
export async function suggestCharacter(input: { type: string; style: string; name?: string }): Promise<SuggestResult<z.infer<typeof characterSchema>>> {
  await getCurrentUser();
  try {
    const raw = await textAI.generate(
      [
        `Character type: ${labelOf(CHARACTER_TYPES, input.type)}`,
        `Art style: ${labelOf(CHARACTER_STYLES, input.style)}`,
        input.name?.trim() ? `Name the creator picked: ${input.name.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      {
        system: `You design memorable ORIGINAL characters for funny AI-animated short videos. Never copy real people or existing characters.
Give a short catchy name, a vivid 1-2 sentence look description, outfit, accessories and personality (short phrases, English).
Reply as JSON: {"name": string, "description": string, "outfit": string, "accessories": string, "personality": string}`,
        json: true,
        timeoutMs: 30_000,
      },
    );
    return { ok: true, data: characterSchema.parse(JSON.parse(raw)) };
  } catch (error) {
    console.warn("[suggest character]", error);
    return { ok: false, error: `The AI could not suggest a character right now (${reason(error)}). Try again.` };
  }
}

function reason(error: unknown) {
  const m = error instanceof Error ? error.message : String(error);
  if (/429|quota|RESOURCE_EXHAUSTED/i.test(m)) return "Gemini's free limit for this account is reached; switch account in Settings";
  return m.slice(0, 120);
}
