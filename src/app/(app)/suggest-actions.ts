"use server";

import { z } from "zod";
import { textAI } from "@/lib/ai/text";
import { getCurrentUser } from "@/lib/auth";
import { parseCast, roleLabel, type CastRow } from "@/lib/cast";
import { ASPECT_RATIOS, CAST_ROLES, CHARACTER_STYLES, CHARACTER_TYPES, GENRES, LANGUAGES, MAX_PROJECT_CHARACTERS, VOICES, labelOf, values } from "@/lib/constants";

export type SuggestResult<T> = { ok: true; data: T } | { ok: false; error: string };

const projectSchema = z.object({ title: z.string().min(2).max(100), idea: z.string().min(10).max(2000) });

/** Title + idea for a new video, based on the genre, language, format and cast the creator picked. */
export async function suggestProject(input: {
  genre: string;
  language: string;
  aspectRatio: string;
  title?: string;
  characterIds?: string[];
  cast?: CastRow[];
}): Promise<SuggestResult<z.infer<typeof projectSchema>>> {
  const user = await getCurrentUser();
  const language = labelOf(LANGUAGES, input.language);
  try {
    // The story is built around the cast: their parts, and the look of saved characters.
    const { isValidObjectId } = await import("mongoose");
    const roles = parseCast(JSON.stringify(input.cast ?? []));
    const ids = [...(input.characterIds ?? []), ...roles.map((r) => r.characterId ?? "")].filter((id) => isValidObjectId(id)).slice(0, MAX_PROJECT_CHARACTERS);
    let saved: { _id: unknown; name: string; dnaPrompt: string; personality?: string }[] = [];
    if (ids.length) {
      const { connectDB } = await import("@/lib/db");
      const { Character } = await import("@/lib/models/Character");
      await connectDB();
      const found = await Character.find({ _id: { $in: ids }, userId: user.id }, { name: 1, dnaPrompt: 1, personality: 1 }).lean();
      saved = ids.map((id) => found.find((c) => String(c._id) === id)).filter((c) => !!c);
    }
    const castText = roles.length
      ? `The cast (the story must use every one of them in their part, with these exact names):\n${roles
          .map((r) => {
            const c = saved.find((s) => String(s._id) === r.characterId);
            return `- ${r.name}: ${roleLabel(r.role)}${r.about ? `, ${r.about}` : ""}${c ? `. Look: ${c.dnaPrompt.slice(0, 200)}` : ""}`;
          })
          .join("\n")}`
      : saved.length
        ? `Main characters (the story must star them, use their names):\n${saved
            .map((c) => `- ${c.name}: ${c.dnaPrompt.slice(0, 300)}${c.personality ? ` Personality: ${c.personality}` : ""}`)
            .join("\n")}`
        : "";
    const raw = await textAI.generate(
      [
        castText,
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
When a cast is given, the idea uses every cast member in their part and by name.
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

const castSchema = z.object({
  cast: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        role: z.enum(values(CAST_ROLES)).catch("side"),
        about: z.string().trim().max(200).catch(""),
        voice: z.enum(values(VOICES)).nullable().catch(null).default(null),
      }),
    )
    .min(1)
    .max(MAX_PROJECT_CHARACTERS),
});

/** The character voices the AI may pick from, for the prompts. */
const VOICE_CHOICES = VOICES.filter((v) => v.group === "character")
  .map((v) => `"${v.value}" (${v.label})`)
  .join(", ");
export type SuggestedCastMember = z.infer<typeof castSchema>["cast"][number];

/**
 * A cast for the story: keeps the members the creator already added (filling in their part) and adds
 * the characters the story still needs, each with a role and a one-line description.
 */
export async function suggestCast(input: {
  genre: string;
  language: string;
  title?: string;
  idea?: string;
  current?: { name: string; role?: string; about?: string }[];
}): Promise<SuggestResult<SuggestedCastMember[]>> {
  await getCurrentUser();
  const language = labelOf(LANGUAGES, input.language);
  const current = (input.current ?? []).filter((c) => c.name?.trim()).slice(0, MAX_PROJECT_CHARACTERS);
  try {
    const raw = await textAI.generate(
      [
        `Genre: ${labelOf(GENRES, input.genre)}`,
        `Language of the video: ${language}`,
        input.title?.trim() ? `Title: ${input.title.trim().slice(0, 100)}` : "",
        input.idea?.trim() ? `Idea: ${input.idea.trim().slice(0, 1500)}` : "",
        current.length
          ? `Cast so far (keep every one, same names; fill in or improve their role and description):\n${current
              .map((c) => `- ${c.name.trim().slice(0, 40)}${c.role ? ` (${roleLabel(c.role)})` : ""}${c.about ? `: ${c.about.slice(0, 200)}` : ""}`)
              .join("\n")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
      {
        system: `You cast funny AI-animated short videos (like desi cartoon shorts where vegetables, animals or people act out a story).
Make the cast this story needs: usually 3 to 6 characters, never more than ${MAX_PROJECT_CHARACTERS}. Keep every character already given.
Each one has:
- name: short and catchy, fitting the story (e.g. "Aloo", "Baingan", "Sheru Bhai"); keep given names exactly.
- role: one of ${CAST_ROLES.map((r) => `"${r.value}" (${r.hint})`).join(", ")}. Usually one hero and one villain.
- about: one short line in English with who they are and their relation to the others, e.g. "Aloo's greedy wife", "a thief who steals from the market", "the richest man in the world".
- voice: the voice that suits them best, one of ${VOICE_CHOICES}. Give each character a different voice.
Original characters only, no real people or famous characters.
Reply as JSON: {"cast": [{"name": string, "role": string, "about": string, "voice": string}]}`,
        json: true,
        timeoutMs: 30_000,
      },
    );
    return { ok: true, data: castSchema.parse(JSON.parse(raw)).cast };
  } catch (error) {
    console.warn("[suggest cast]", error);
    return { ok: false, error: `The AI could not suggest a cast right now (${reason(error)}). Try again.` };
  }
}

const memberSchema = z.object({ about: z.string().trim().min(3).max(200), voice: z.enum(values(VOICES)).nullable().catch(null).default(null) });

/**
 * One line about one cast member, from their part and the rest of the story (e.g. a villain in a story
 * about Aloo and Mooli becomes "a sneaky thief who wants Mooli's jewellery"), plus a voice that suits them.
 */
export async function describeCastMember(input: {
  genre: string;
  language: string;
  title?: string;
  idea?: string;
  member: { name: string; role: string; about?: string; characterId?: string | null };
  others?: { name: string; role?: string; about?: string; characterId?: string | null }[];
}): Promise<SuggestResult<z.infer<typeof memberSchema>>> {
  const user = await getCurrentUser();
  const name = input.member.name.trim().slice(0, 40);
  if (!name) return { ok: false, error: "Give the character a name first." };
  const others = (input.others ?? []).filter((o) => o.name?.trim() && o.name.trim().toLowerCase() !== name.toLowerCase()).slice(0, MAX_PROJECT_CHARACTERS);
  try {
    // Parts played by saved characters: what they look like (a lion stays a lion).
    const { isValidObjectId } = await import("mongoose");
    const ids = [input.member, ...others].map((m) => m.characterId ?? "").filter((id) => isValidObjectId(id));
    const looks = new Map<string, string>();
    if (ids.length) {
      const { connectDB } = await import("@/lib/db");
      const { Character } = await import("@/lib/models/Character");
      await connectDB();
      for (const c of await Character.find({ _id: { $in: ids }, userId: user.id }, { dnaPrompt: 1 }).lean()) looks.set(String(c._id), c.dnaPrompt.slice(0, 160));
    }
    const lookOf = (m: { characterId?: string | null }) => (m.characterId && looks.get(m.characterId) ? `. Looks like: ${looks.get(m.characterId)}` : "");
    const raw = await textAI.generate(
      [
        `Genre: ${labelOf(GENRES, input.genre)}`,
        input.title?.trim() ? `Title: ${input.title.trim().slice(0, 100)}` : "",
        input.idea?.trim() ? `Idea: ${input.idea.trim().slice(0, 1500)}` : "",
        others.length
          ? `The rest of the cast:\n${others.map((o) => `- ${o.name.trim().slice(0, 40)}${o.role ? ` (${roleLabel(o.role)})` : ""}${o.about ? `: ${o.about.slice(0, 200)}` : ""}${lookOf(o)}`).join("\n")}`
          : "",
        `Describe: ${name}, who plays the ${roleLabel(input.member.role)}${lookOf(input.member)}${input.member.about?.trim() ? `. The creator's note: ${input.member.about.trim().slice(0, 200)}` : ""}`,
      ]
        .filter(Boolean)
        .join("\n"),
      {
        system: `You cast funny AI-animated short videos (like desi cartoon shorts where vegetables, animals or people act out a story).
Write one short, fun line in English (at most 15 words) saying who this character is in THIS story: their personality and a concrete tie to the other cast members by name (who they love, fight, cheat, envy or help), fitting their part. For example, in a story about a lazy goat and a parrot: "the parrot's bossy landlady who wants three months' rent by Friday". Write something new for this cast; never reuse the example. Build on the creator's note when there is one, adding a detail rather than repeating it. Say whether the character is a man, a woman, a kid or an animal when the name does not make it clear.
Also pick the voice that suits them best, one of ${VOICE_CHOICES}.
Original characters only, no real people or famous characters.
Reply as JSON: {"about": string, "voice": string}`,
        json: true,
        timeoutMs: 25_000,
      },
    );
    return { ok: true, data: memberSchema.parse(JSON.parse(raw)) };
  } catch (error) {
    console.warn("[describe cast member]", error);
    return { ok: false, error: `The AI could not write this right now (${reason(error)}). Try again.` };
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
      // The whole story before and after, so a rewritten scene still follows the one before it and leads to the next.
      const scenes = p.script?.scenes ?? [];
      const number = scenes.findIndex((s) => String(s._id) === input.sceneId) + 1;
      const said = (s: { dialogue?: { speaker: string; line: string }[] }) => (s.dialogue ?? []).map((d) => `${d.speaker}: "${d.line}"`).join(" ");
      const sceneList = scenes
        .map((s, i) => `${i + 1}.${i + 1 === number ? " (THIS SCENE)" : ""}${s.place ? ` [${s.place}]` : ""} ${s.visual}${said(s) ? ` Says: ${said(s)}` : ""}`)
        .join("\n");
      const story = [
        p.script?.logline && `Story: ${p.script.logline}`,
        p.script?.world && `World: ${p.script.world}`,
        p.script?.characters?.length && `Characters (always drawn like this):\n${p.script.characters.map((c) => `- ${c.name}: ${c.look}`).join("\n")}`,
        sceneList && `All scenes in order:\n${sceneList}`,
      ]
        .filter(Boolean)
        .join("\n");

      if (input.kind === "script-instructions") {
        system = "Give 2 or 3 short creative directions for writing this short video's script: a twist, a funny line, pacing. One sentence each, English, under 220 characters in total. Reply with the text only.";
        prompt = about + current;
      } else if (input.kind === "overlay-hook") {
        system = `Write a hook to show as big text at the top of a short video so people keep watching. At most 6 words, in ${language === "Roman Urdu" ? "Roman Urdu" : language}, may end with one emoji. Reply with the text only, no quotes.`;
        prompt = about + current;
      } else if (input.kind === "scene-visual") {
        if (!scene) throw new Error("Scene not found");
        system =
          "Describe ONE shot for an AI image/video model: who is there, where, what they do, expression, lighting. English, 1-2 sentences, no on-screen text, no aspect ratio. It must fit the story at this point: follow from the scene before, lead to the scene after, keep the same place, props and characters (by their exact names), and add nothing unrelated. Reply with the description only.";
        prompt = `${about}\n${story}\nRewrite scene ${number}${scene.place ? ` (place: ${scene.place})` : ""}: ${scene.visual}${current}`;
      } else {
        if (!scene) throw new Error("Scene not found");
        system = `Write short spoken dialogue for this scene in ${language === "Roman Urdu" ? "Roman Urdu (Urdu in English letters)" : language}. One line per row as "Speaker: line", 1 to 3 rows, about 2.5 words per second for a ${scene.durationSec}-second scene. The lines carry on from the scenes before and set up the next one; speakers are characters on screen in this scene (exact names) or "Narrator". Reply with the rows only.`;
        prompt = `${about}\n${story}\nWrite the lines for scene ${number}: ${scene.visual}\nCurrent lines:\n${(scene.dialogue ?? []).map((d) => `${d.speaker}: ${d.line}`).join("\n")}${current}`;
      }
    }
    const text = (await textAI.generate(prompt, { system, timeoutMs: 30_000 })).trim().replace(/^["']|["']$/g, "");
    if (!text) throw new Error("empty reply");
    return { ok: true, data: text };
  } catch (error) {
    return { ok: false, error: `AI could not fill this (${reason(error)}).` };
  }
}
