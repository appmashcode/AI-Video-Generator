"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { buildCharacterDna } from "@/lib/ai/character-dna";
import { getCurrentUser } from "@/lib/auth";
import { generateLooks } from "@/lib/characters/generate-looks";
import { CHARACTER_STYLES, CHARACTER_TYPES, IMAGE_CREDIT_COST, LOOKS_PER_BATCH, values } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Character } from "@/lib/models/Character";
import { User } from "@/lib/models/User";
import { removeFolder } from "@/lib/storage";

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

const BATCH_COST = LOOKS_PER_BATCH * IMAGE_CREDIT_COST;

export async function createCharacter(_prev: CharacterFormState, formData: FormData): Promise<CharacterFormState> {
  const user = await getCurrentUser();

  const parsed = characterSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  await connectDB();
  // Check the balance before spending time on the AI; generateLooks charges atomically.
  const fresh = await User.findById(user.id, { credits: 1 }).lean();
  if ((fresh?.credits ?? 0) < BATCH_COST) return { message: `Not enough credits: creating a character needs ${BATCH_COST}.` };

  const { dnaPrompt } = await buildCharacterDna(parsed.data);
  const character = await Character.create({ ...parsed.data, dnaPrompt, userId: user.id });
  const id = String(character._id);

  const result = await generateLooks(user.id, id, dnaPrompt, LOOKS_PER_BATCH);
  if (result.added === 0) {
    await Character.deleteOne({ _id: id });
    await removeFolder(`characters/${id}`);
    return { message: result.error ?? "Image generation failed. Please try again." };
  }

  revalidatePath("/characters");
  revalidatePath("/", "layout"); // credits in the sidebar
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
  if (!(await Character.exists({ _id: id, userId: user.id }))) return { error: "Character not found." };

  const result = await generateLooks(user.id, id, prompt, LOOKS_PER_BATCH);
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
