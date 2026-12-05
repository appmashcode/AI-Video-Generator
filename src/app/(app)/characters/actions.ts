"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { buildCharacterDna } from "@/lib/ai/character-dna";
import { getCurrentUser } from "@/lib/auth";
import { generateLooks } from "@/lib/characters/generate-looks";
import { decodeSample, readSample, sampleFromLink, toDataUrl, SAMPLE_SIZE, type SampleReading } from "@/lib/characters/sample";
import { resizeToJpeg } from "@/lib/media/resize";
import { CHARACTER_STYLES, CHARACTER_TYPES, LOOKS_PER_BATCH, values } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Character } from "@/lib/models/Character";
import { loadFile, removeFolder, saveFile } from "@/lib/storage";

type Field = "name" | "description" | "type" | "style" | "outfit" | "accessories" | "personality";
export type CharacterFormState = { errors?: Partial<Record<Field, string[]>>; message?: string } | undefined;
export type LooksState = { message?: string; error?: string } | undefined;

const optionalText = z.string().trim().max(200).optional().default("");

const characterSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(40),
  description: z.string().trim().min(10, "Describe the character in at least 10 characters").max(1000),
  type: z.enum(values(CHARACTER_TYPES)),
  style: z.enum(values(CHARACTER_STYLES)),
  outfit: optionalText,
  accessories: optionalText,
  personality: optionalText,
});


export async function createCharacter(_prev: CharacterFormState, formData: FormData): Promise<CharacterFormState> {
  const user = await getCurrentUser();

  const parsed = characterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  await connectDB();

  // A sample picture is used as the reference, unless AI said it shows a well-known character.
  const sample = formData.get("sampleKnown") === "1" ? null : decodeSample(formData.get("sample"));

  const { dnaPrompt } = await buildCharacterDna(parsed.data);
  const character = await Character.create({ ...parsed.data, dnaPrompt, userId: user.id });
  const id = String(character._id);

  let sampleJpeg: Buffer | null = null;
  if (sample) {
    try {
      sampleJpeg = await resizeToJpeg(sample, SAMPLE_SIZE);
      await saveFile(`characters/${id}/sample.jpg`, sampleJpeg);
      await Character.updateOne({ _id: id }, { $set: { sampleFile: "sample.jpg" } });
    } catch {
      sampleJpeg = null; // an unreadable sample: draw from the description only
    }
  }

  const result = await generateLooks(user.id, id, dnaPrompt, LOOKS_PER_BATCH, sampleJpeg);
  if (result.added === 0) {
    await Character.deleteOne({ _id: id });
    await removeFolder(`characters/${id}`);
    return { message: result.error ?? "Image generation failed. Please try again." };
  }

  revalidatePath("/characters");
  revalidatePath("/", "layout"); // image usage in the sidebar
  redirect(`/characters/${id}`);
}

export async function generateMoreLooks(_prev: LooksState, formData: FormData): Promise<LooksState> {
  const user = await getCurrentUser();
  const id = String(formData.get("id") ?? "");
  const prompt = String(formData.get("dnaPrompt") ?? "").trim();
  if (!isValidObjectId(id)) return { error: "Character not found." };
  if (prompt.length < 20) return { error: "The prompt is too short (at least 20 characters)." };
  if (prompt.length > 2000) return { error: "The prompt is too long (2000 characters max)." };

  await connectDB();
  const character = await Character.findOne({ _id: id, userId: user.id }, { sampleFile: 1 }).lean();
  if (!character) return { error: "Character not found." };
  const sample = character.sampleFile ? await loadFile(`characters/${id}/${character.sampleFile}`) : null;

  const result = await generateLooks(user.id, id, prompt, LOOKS_PER_BATCH, sample);
  revalidatePath(`/characters/${id}`);
  revalidatePath("/", "layout");
  if (result.added === 0) return { error: result.error ?? "Image generation failed. Please try again." };
  return { message: `${result.added} new looks added.`, error: result.error };
}

export async function chooseMainLook(formData: FormData) {
  const user = await getCurrentUser();
  const id = String(formData.get("id") ?? "");
  const file = String(formData.get("file") ?? "");
  if (!isValidObjectId(id)) return;

  await connectDB();
  // Only accept a file that really belongs to this character.
  await Character.updateOne({ _id: id, userId: user.id, "images.file": file }, { $set: { masterFile: file } });
  revalidatePath(`/characters/${id}`);
  revalidatePath("/characters");
}

export async function deleteCharacter(formData: FormData) {
  const user = await getCurrentUser();
  const id = String(formData.get("id") ?? "");
  if (!isValidObjectId(id)) return;

  await connectDB();
  const res = await Character.deleteOne({ _id: id, userId: user.id });
  if (res.deletedCount) await removeFolder(`characters/${id}`);
  revalidatePath("/characters");
  redirect("/characters");
}

export type SampleResult = { ok: true; sample: string; fields: SampleReading } | { ok: false; error: string };

/**
 * "Start from a sample": takes a picture (already shrunk in the browser) or a link, and AI reads the
 * character in it to fill the form. Returns the picture as a small JPEG data URL for the form to send.
 */
export async function analyzeSample(input: { image?: string; link?: string; hint?: string }): Promise<SampleResult> {
  await getCurrentUser();
  const hint = (input.hint ?? "").trim().slice(0, 200);
  let picture: Buffer;
  try {
    if (input.link?.trim()) picture = await sampleFromLink(input.link.slice(0, 2000));
    else {
      const decoded = decodeSample(input.image);
      if (!decoded) return { ok: false, error: "Choose a PNG, JPG or WebP picture." };
      picture = await resizeToJpeg(decoded, SAMPLE_SIZE);
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The picture could not be loaded." };
  }
  try {
    return { ok: true, sample: toDataUrl(picture), fields: await readSample(picture, hint) };
  } catch (error) {
    const m = error instanceof Error ? error.message : String(error);
    console.warn("[sample]", m);
    return {
      ok: false,
      error: /429|quota|RESOURCE_EXHAUSTED/i.test(m)
        ? "Gemini's free limit for this account is reached; switch account in Settings."
        : "AI could not read the character in this picture. Try another picture.",
    };
  }
}
