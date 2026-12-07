"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { setGeminiImages } from "@/lib/image-backup";
import { canManageKeySets, setActiveKeySet } from "@/lib/keysets";

/** Switches which AI key set the whole app uses. */
export async function switchKeySet(formData: FormData) {
  const user = await getCurrentUser();
  if (!canManageKeySets(user.email)) return;
  const id = String(formData.get("keyset") ?? "");
  if (await setActiveKeySet(id)) revalidatePath("/", "layout");
}

/** Turns the Gemini image backup (used when Cloudflare's free images run out) on or off. */
export async function toggleGeminiImages(on: boolean) {
  const user = await getCurrentUser();
  if (!canManageKeySets(user.email)) return;
  await setGeminiImages(on);
  revalidatePath("/", "layout");
}
