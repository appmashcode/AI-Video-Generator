"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Project } from "@/lib/models/Project";
import { pickSounds } from "@/lib/sfx/pick";

export type SoundActionState = { ok?: string; error?: string } | undefined;

/** Lets the AI pick sound effects for every scene of the project (replacing the ones there). */
export async function suggestSounds(_prev: SoundActionState, formData: FormData): Promise<SoundActionState> {
  const user = await getCurrentUser();
  const projectId = String(formData.get("projectId") ?? "");
  if (!isValidObjectId(projectId)) return { error: "Project not found." };
  await connectDB();
  const project = await Project.findOne({ _id: projectId, userId: user.id }, { script: 1 }).lean();
  const scenes = project?.script?.scenes ?? [];
  if (!scenes.length) return { error: "Write a script first." };

  let picked;
  try {
    picked = await pickSounds({ logline: project?.script?.logline, world: project?.script?.world, scenes });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { error: `The AI could not pick sounds right now (${message.slice(0, 120)}). Please try again.` };
  }
  await Project.bulkWrite(
    scenes.map((s, i) => ({
      updateOne: { filter: { _id: projectId, "script.scenes._id": s._id }, update: { $set: { "script.scenes.$.sounds": picked[i] } } },
    })),
  );
  revalidatePath(`/projects/${projectId}`);
  const count = picked.reduce((n, list) => n + list.length, 0);
  return { ok: count ? `${count} sound effect${count === 1 ? "" : "s"} added. Edit a scene to change them.` : "The AI found no sounds that fit these scenes." };
}
