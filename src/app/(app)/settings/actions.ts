"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { canManageKeySets, setActiveKeySet } from "@/lib/keysets";

/** Switches which AI key set the whole app uses. */
export async function switchKeySet(formData: FormData) {
  const user = await getCurrentUser();
  if (!canManageKeySets(user.email)) return;
  const id = String(formData.get("keyset") ?? "");
  if (await setActiveKeySet(id)) revalidatePath("/", "layout");
}
