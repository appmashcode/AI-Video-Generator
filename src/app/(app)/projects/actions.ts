"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { ASPECT_RATIOS, GENRES, LANGUAGES, MAX_PROJECT_CHARACTERS, values } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Character } from "@/lib/models/Character";
import { Project } from "@/lib/models/Project";
import { removeFolder } from "@/lib/storage";

export type ProjectFormState =
  | { errors?: Partial<Record<"title" | "idea" | "genre" | "language" | "aspectRatio", string[]>>; message?: string }
  | undefined;

const projectSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(100),
  idea: z.string().trim().max(2000, "Idea must be 2000 characters or less").default(""),
  genre: z.enum(values(GENRES)),
  language: z.enum(values(LANGUAGES)),
  aspectRatio: z.enum(values(ASPECT_RATIOS)),
});

export async function createProject(_prev: ProjectFormState, formData: FormData): Promise<ProjectFormState> {
  // Server Actions are public endpoints: always re-check who is calling.
  const user = await getCurrentUser();

  const parsed = projectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  // The characters picked at the top of the form become the video's cast (only the user's own, in pick order).
  const ids = [...new Set(formData.getAll("characterIds").map(String))].filter(isValidObjectId).slice(0, MAX_PROJECT_CHARACTERS);

  await connectDB();
  const mine = ids.length ? await Character.find({ _id: { $in: ids }, userId: user.id }, { _id: 1 }).lean() : [];
  const allowed = new Set(mine.map((c) => String(c._id)));
  const project = await Project.create({ ...parsed.data, characterIds: ids.filter((id) => allowed.has(id)), userId: user.id });
  revalidatePath("/projects");
  redirect(`/projects/${project._id}`);
}

export async function deleteProject(formData: FormData) {
  const user = await getCurrentUser();
  const id = String(formData.get("id") ?? "");
  if (!isValidObjectId(id)) return;

  await connectDB();
  const res = await Project.deleteOne({ _id: id, userId: user.id });
  if (res.deletedCount) await removeFolder(`projects/${id}`);
  revalidatePath("/projects");
  redirect("/projects");
}
