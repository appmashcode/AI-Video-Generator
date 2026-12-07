"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { MAX_SCENE_SEC, MIN_SCENE_SEC } from "@/lib/editor/types";
import { Project } from "@/lib/models/Project";

const position = z.enum(["top", "middle", "bottom"]);
const size = z.enum(["S", "M", "L"]);
const seconds = z.number().finite().min(0).max(3600);
const line = z.object({ text: z.string().max(300), start: seconds, end: seconds });

const editSchema = z.object({
  projectId: z.string(),
  scenes: z
    .array(
      z.object({
        id: z.string(),
        durationSec: z.number().min(MIN_SCENE_SEC).max(MAX_SCENE_SEC),
        trimStart: z.number().min(0).max(600),
        transition: z.enum(["cut", "fade", "flash"]),
      }),
    )
    .max(60),
  captionsEnabled: z.boolean(),
  musicVolume: z.number().min(0).max(100),
  edit: z.object({
    captionStyle: z.enum(["tiktok", "box", "minimal"]),
    captionPosition: position,
    captionSize: size,
    captionItems: z.array(line).max(500).nullable(),
    texts: z
      .array(
        z.object({
          id: z.string().max(40),
          text: z.string().max(200),
          start: seconds,
          end: seconds,
          position,
          style: z.enum(["bold", "box", "yellow"]),
          size,
        }),
      )
      .max(30),
    voiceVolume: z.number().min(0).max(200),
    clipVolume: z.number().min(0).max(200),
    sfxVolume: z.number().min(0).max(200).optional().default(100),
    musicStart: seconds,
    musicFadeIn: z.boolean(),
    musicFadeOut: z.boolean(),
  }),
});

export type SaveEditResult = { ok: true; savedAt: number } | { ok: false; error: string };

/**
 * Saves the editor state: scene order, trims and transitions go onto the scenes (so the project
 * page shows the same order), everything else into project.edit.
 */
export async function saveEdit(json: string): Promise<SaveEditResult> {
  const user = await getCurrentUser();
  let parsed;
  try {
    parsed = editSchema.safeParse(JSON.parse(json));
  } catch {
    return { ok: false, error: "Invalid data." };
  }
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid data." };
  const data = parsed.data;
  if (!isValidObjectId(data.projectId)) return { ok: false, error: "Project not found." };

  await connectDB();
  // Retry once if something else (voice generation, an upload) changed the project meanwhile,
  // so we never write back an old copy of the scenes over newer data.
  for (let attempt = 0; attempt < 3; attempt++) {
    const project = await Project.findOne({ _id: data.projectId, userId: user.id }, { script: 1, updatedAt: 1 }).lean();
    if (!project?.script) return { ok: false, error: "Project not found." };

    const byId = new Map(project.script.scenes.map((s) => [String(s._id), s]));
    if (data.scenes.length !== byId.size || data.scenes.some((s) => !byId.has(s.id))) {
      return { ok: false, error: "The scenes changed in another tab. Reload the editor." };
    }
    const scenes = data.scenes.map((s) => {
      const current = byId.get(s.id)!;
      const maxTrim = current.clipDuration ? Math.max(0, current.clipDuration - 0.5) : 0;
      return {
        ...current,
        durationSec: Math.round(s.durationSec * 100) / 100,
        trimStart: Math.round(Math.min(s.trimStart, maxTrim) * 100) / 100,
        transition: s.transition,
      };
    });
    const sortLines = <T extends { start: number; end: number }>(items: T[]) =>
      items.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);

    const res = await Project.updateOne(
      { _id: data.projectId, userId: user.id, updatedAt: project.updatedAt },
      {
        $set: {
          "script.scenes": scenes,
          "finish.captions": data.captionsEnabled,
          "finish.musicVolume": Math.round(data.musicVolume),
          edit: {
            ...data.edit,
            captionItems: data.edit.captionItems ? sortLines(data.edit.captionItems.filter((c) => c.text.trim())) : undefined,
            texts: sortLines(data.edit.texts),
          },
        },
      },
      { runValidators: true },
    );
    if (res.matchedCount) {
      revalidatePath(`/projects/${data.projectId}`);
      return { ok: true, savedAt: Date.now() };
    }
  }
  return { ok: false, error: "Could not save because the project keeps changing. Try again." };
}
