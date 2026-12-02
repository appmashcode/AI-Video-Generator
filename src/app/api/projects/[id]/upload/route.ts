import { randomBytes } from "node:crypto";
import path from "node:path";
import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { MAX_AUDIO_BYTES, MAX_CLIP_BYTES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { probe } from "@/lib/media/ffmpeg";
import { Project } from "@/lib/models/Project";
import { projectFileKey } from "@/lib/render/render";
import { getSession } from "@/lib/session";
import { removeFile, saveFile } from "@/lib/storage";

const VIDEO_EXT = new Set([".mp4", ".mov", ".webm", ".mkv", ".m4v"]);
const AUDIO_EXT = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg", ".webm", ".flac"]);

const fail = (message: string, status = 400) => Response.json({ error: message }, { status });

/**
 * Uploads a scene clip (?kind=clip&sceneId=...), a voice recording (?kind=recording)
 * or background music (?kind=music). The file is checked with ffprobe before it is kept.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/projects/[id]/upload">) {
  const { id } = await ctx.params;
  const kind = req.nextUrl.searchParams.get("kind");
  const sceneId = req.nextUrl.searchParams.get("sceneId") ?? "";
  if (!isValidObjectId(id) || !["clip", "recording", "music"].includes(kind ?? "")) return fail("Bad request");
  if (kind === "clip" && !isValidObjectId(sceneId)) return fail("Bad scene");

  const session = await getSession();
  if (!session) return fail("Please log in again.", 401);
  await connectDB();
  const project = await Project.findOne({ _id: id, userId: session.userId }, { script: 1, voice: 1, finish: 1 }).lean();
  if (!project) return fail("Project not found.", 404);
  const scene = kind === "clip" ? project.script?.scenes.find((s) => String(s._id) === sceneId) : null;
  if (kind === "clip" && !scene) return fail("Scene not found.", 404);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("The upload could not be read.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return fail("Choose a file to upload.");
  const ext = path.extname(file.name).toLowerCase();
  const isVideo = kind === "clip";
  if (!(isVideo ? VIDEO_EXT : AUDIO_EXT).has(ext)) {
    return fail(isVideo ? "Upload a video (mp4, mov, webm, mkv)." : "Upload audio (mp3, wav, m4a, aac, ogg).");
  }
  const max = isVideo ? MAX_CLIP_BYTES : MAX_AUDIO_BYTES;
  if (file.size > max) return fail(`The file is too big (max ${Math.round(max / 1024 / 1024)} MB).`);

  const folder = kind === "clip" ? "clips" : kind === "recording" ? "recording" : "music";
  const name = `${kind === "clip" ? sceneId : kind}-${Date.now()}-${randomBytes(3).toString("hex")}${ext}`;
  const key = projectFileKey(id, folder, name);
  await saveFile(key, Buffer.from(await file.arrayBuffer()));

  // Make sure it really is media we can use.
  let info;
  try {
    info = await probe(path.join(process.cwd(), "storage", key));
    if (isVideo && !info.hasVideo) throw new Error("This file has no video.");
    if (!isVideo && !info.hasAudio) throw new Error("This file has no audio.");
    if (info.duration < 0.5) throw new Error("This file is too short.");
  } catch (error) {
    await removeFile(key);
    return fail(error instanceof Error ? error.message : "This file could not be read.");
  }

  let old: string | null | undefined;
  if (kind === "clip") {
    old = scene?.clipFile;
    await Project.updateOne(
      { _id: id, "script.scenes._id": sceneId },
      {
        $set: {
          "script.scenes.$.clipFile": name,
          "script.scenes.$.clipDuration": Math.round(info.duration * 1000) / 1000,
          "script.scenes.$.clipHasAudio": info.hasAudio,
        },
      },
    );
  } else if (kind === "recording") {
    old = project.voice?.recordingFile;
    await Project.updateOne({ _id: id }, { $set: { "voice.recordingFile": name, "voice.recordingDuration": info.duration } });
  } else {
    old = project.finish?.musicFile;
    await Project.updateOne({ _id: id }, { $set: { "finish.musicFile": name } });
  }
  if (old) await removeFile(projectFileKey(id, folder, old));

  revalidatePath(`/projects/${id}`);
  return Response.json({ ok: true, duration: info.duration });
}
