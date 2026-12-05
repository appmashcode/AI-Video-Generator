"use server";

import { z } from "zod";
import { textAI } from "@/lib/ai/text";
import { getCurrentUser } from "@/lib/auth";
import { ASPECT_RATIOS, CHARACTER_STYLES, CHARACTER_TYPES, GENRES, LANGUAGES, labelOf } from "@/lib/constants";

export type SuggestResult<T> = { ok: true; data: T } | { ok: false; error: string };

const projectSchema = z.object({ title: z.string().min(2).max(100), idea: z.string().min(10).max(2000) });

/** Title + idea for a new video, based on the genre, language and format the creator picked. */
export async function suggestProject(input: { genre: string; language: string; aspectRatio: string; title?: string; characterIds?: string[] }): Promise<
  SuggestResult<z.infer<typeof projectSchema>>
> {
  const user = await getCurrentUser();
  const language = labelOf(LANGUAGES, input.language);
  try {
    // The story is built around the characters the creator picked.
    const { isValidObjectId } = await import("mongoose");
    const ids = (input.characterIds ?? []).filter((id) => isValidObjectId(id)).slice(0, 4);
    let cast: { name: string; dnaPrompt: string; personality?: string }[] = [];
    if (ids.length) {
      const { connectDB } = await import("@/lib/db");
      const { Character } = await import("@/lib/models/Character");
      await connectDB();
      const found = await Character.find({ _id: { $in: ids }, userId: user.id }, { name: 1, dnaPrompt: 1, personality: 1 }).lean();
      cast = ids.map((id) => found.find((c) => String(c._id) === id)).filter((c) => !!c);
    }
    const raw = await textAI.generate(
      [
        cast.length
          ? `Main characters (the story must star them, use their names):\n${cast
              .map((c) => `- ${c.name}: ${c.dnaPrompt.slice(0, 300)}${c.personality ? ` Personality: ${c.personality}` : ""}`)
              .join("\n")}`
          : "",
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

export type FillKind = "script-instructions" | "character-edit" | "overlay-hook" | "scene-visual" | "scene-dialogue";

/**
 * One text suggestion for a single form field, based on the project or character it belongs to.
 * Only reads data the signed-in user owns.
 */
export async function suggestText(input: { kind: FillKind; projectId?: string; characterId?: string; sceneId?: string; current?: string }): Promise<SuggestResult<string>> {
  const user = await getCurrentUser();
  const { isValidObjectId } = await import("mongoose");
  const { connectDB } = await import("@/lib/db");
  await connectDB();
  try {
    let prompt = "";
    let system = "";
    const current = input.current?.trim() ? `\nThe field currently says: ${input.current.trim().slice(0, 500)}\nWrite a different, better version.` : "";

    if (input.kind === "character-edit") {
      if (!input.characterId || !isValidObjectId(input.characterId)) throw new Error("Character not found");
      const { Character } = await import("@/lib/models/Character");
      const c = await Character.findOne({ _id: input.characterId, userId: user.id }, { name: 1, dnaPrompt: 1 }).lean();
      if (!c) throw new Error("Character not found");
      system = "Suggest ONE fun, visual change to this cartoon character's look (outfit colour, an accessory, a prop, hair or fur style). Reply with a short instruction only, under 12 words, no quotes, e.g. make the suit purple.";
      prompt = `Character ${c.name}: ${c.dnaPrompt}${current}`;
    } else {
      if (!input.projectId || !isValidObjectId(input.projectId)) throw new Error("Project not found");
      const { Project } = await import("@/lib/models/Project");
      const p = await Project.findOne({ _id: input.projectId, userId: user.id }, { title: 1, idea: 1, genre: 1, language: 1, script: 1 }).lean();
      if (!p) throw new Error("Project not found");
      const language = labelOf(LANGUAGES, p.language ?? "roman-urdu");
      const about = `Video: ${p.title}\nGenre: ${labelOf(GENRES, p.genre ?? "funny")}\nIdea: ${p.idea ?? ""}`;
      const scene = input.sceneId ? p.script?.scenes.find((s) => String(s._id) === input.sceneId) : undefined;
      const sceneList = (p.script?.scenes ?? []).map((s, i) => `${i + 1}. ${s.visual}`).join("\n");

      if (input.kind === "script-instructions") {
        system = "Give 2 or 3 short creative directions for writing this short video's script: a twist, a funny line, pacing. One sentence each, English, under 220 characters in total. Reply with the text only.";
        prompt = about + current;
      } else if (input.kind === "overlay-hook") {
        system = `Write a hook to show as big text at the top of a short video so people keep watching. At most 6 words, in ${language === "Roman Urdu" ? "Roman Urdu" : language}, may end with one emoji. Reply with the text only, no quotes.`;
        prompt = about + current;
      } else if (input.kind === "scene-visual") {
        if (!scene) throw new Error("Scene not found");
        system = "Describe ONE shot for an AI image/video model: who is there, where, what they do, expression, lighting. English, 1-2 sentences, no on-screen text, no aspect ratio. Reply with the description only.";
        prompt = `${about}\nAll scenes:\n${sceneList}\nRewrite this scene: ${scene.visual}${current}`;
      } else {
        if (!scene) throw new Error("Scene not found");
        system = `Write short spoken dialogue for this scene in ${language === "Roman Urdu" ? "Roman Urdu (Urdu in English letters)" : language}. One line per row as "Speaker: line", 1 to 3 rows, about 2.5 words per second for a ${scene.durationSec}-second scene. Reply with the rows only.`;
        prompt = `${about}\nScene: ${scene.visual}\nCurrent lines:\n${(scene.dialogue ?? []).map((d) => `${d.speaker}: ${d.line}`).join("\n")}${current}`;
      }
    }
    const text = (await textAI.generate(prompt, { system, timeoutMs: 30_000 })).trim().replace(/^["']|["']$/g, "");
    if (!text) throw new Error("empty reply");
    return { ok: true, data: text };
  } catch (error) {
    return { ok: false, error: `AI could not fill this (${reason(error)}).` };
  }
}
