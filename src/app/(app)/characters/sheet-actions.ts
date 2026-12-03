"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { editLook, generateSheet } from "@/lib/characters/sheet";
import { EXPRESSIONS, SHEET_VIEWS, VOICES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Character } from "@/lib/models/Character";

export type SheetState = { ok?: string; error?: string } | undefined;

/** what = "sheet" | "expressions" | "sheet:side" | "expressions:happy" */
export async function makeSheet(_prev: SheetState, formData: FormData): Promise<SheetState> {
  const user = await getCurrentUser();
  const id = String(formData.get("id") ?? "");
  const [group, single] = String(formData.get("what") ?? "").split(":");
  if (group !== "sheet" && group !== "expressions") return { error: "Unknown request." };
  const all = group === "sheet" ? SHEET_VIEWS.map((v) => v.value) : EXPRESSIONS.map((e) => e.value);
  const kinds = (single ? all.filter((k) => k === single) : all).map((kind) => ({ group: group as "sheet" | "expressions", kind }));
  if (!kinds.length) return { error: "Unknown view." };

  const r = await generateSheet(user.id, id, kinds);
  revalidatePath(`/characters/${id}`);
  revalidatePath("/", "layout"); // image usage in the sidebar
  if (!r.made) return { error: r.errors[0] ?? "Nothing was made." };
  return { ok: `${r.made} image${r.made === 1 ? "" : "s"} made.`, error: r.errors.length ? `${r.errors.length} failed: ${r.errors[0]}` : undefined };
}

export async function editCharacterLook(_prev: SheetState, formData: FormData): Promise<SheetState> {
  const user = await getCurrentUser();
  const id = String(formData.get("id") ?? "");
  const instruction = String(formData.get("instruction") ?? "").trim();
  if (instruction.length < 3) return { error: "Say what to change, e.g. \"make the suit red\"." };
  if (instruction.length > 300) return { error: "Keep the change under 300 characters." };
  const r = await editLook(user.id, id, instruction);
  revalidatePath(`/characters/${id}`);
  revalidatePath("/", "layout");
  return r.ok ? { ok: "New look made and set as the main look. The old one is still in the list." } : { error: r.error };
}

export async function setCharacterVoice(formData: FormData) {
  const user = await getCurrentUser();
  const id = String(formData.get("id") ?? "");
  const voice = String(formData.get("voice") ?? "");
  if (!isValidObjectId(id)) return;
  await connectDB();
  await Character.updateOne({ _id: id, userId: user.id }, { $set: { voice: VOICES.some((v) => v.value === voice) ? voice : null } });
  revalidatePath(`/characters/${id}`);
}
