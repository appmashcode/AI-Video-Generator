import { randomBytes } from "node:crypto";
import path from "node:path";
import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { dnaForScene } from "@/lib/ai/character-dna";
import { transcribe } from "@/lib/ai/transcribe";
import {
  ASPECT_RATIOS,
  CHARACTER_STYLES,
  IMAGE_CREDIT_COST,
  LANGUAGES,
  MAX_AUDIO_BYTES,
  MAX_PROJECT_CHARACTERS,
  type AspectRatio,
  type Language,
} from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { probe } from "@/lib/media/ffmpeg";
import { Character } from "@/lib/models/Character";
import { Project } from "@/lib/models/Project";
import { User } from "@/lib/models/User";
import { projectFileKey } from "@/lib/render/render";
import { generateSceneKeyframe } from "@/lib/script/keyframes";
import { getSession } from "@/lib/session";
import { removeFolder, saveFile } from "@/lib/storage";
import { planVisuals, scenesFromTranscript } from "@/lib/voice-to-video/plan";

const AUDIO_EXT = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg", ".webm", ".flac"]);
/** Longest voiceover accepted, in seconds. */
const MAX_VOICE_SECONDS = 180;
const ROMAN_URDU_HINT = "Assalam o alaikum doston, aaj main aapko ek kahani sunata hoon. Yeh kya ho raha hai?";

const fail = (message: string, status = 400) => Response.json({ error: message }, { status });
const pick = <T extends readonly { value: string }[]>(list: T, value: unknown, fallback: T[number]["value"]) =>
  (list.some((i) => i.value === value) ? value : fallback) as T[number]["value"];

/**
 * Voice → Video: takes a voiceover and creates a ready project from it. The recording is transcribed,
 * cut into scenes that follow its timing, each scene gets a visual from the AI, and (optionally)
 * a keyframe image. The creator then renders it from the normal project page.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return fail("Please log in again.", 401);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("The upload could not be read.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return fail("Choose your voice recording.");
  const ext = path.extname(file.name).toLowerCase();
  if (!AUDIO_EXT.has(ext)) return fail("Upload audio (mp3, wav, m4a, aac, ogg).");
  if (file.size > MAX_AUDIO_BYTES) return fail(`The file is too big (max ${MAX_AUDIO_BYTES / 1024 / 1024} MB).`);

  const language = pick(LANGUAGES, form.get("language"), "roman-urdu") as Language;
  const aspectRatio = pick(ASPECT_RATIOS, form.get("aspectRatio"), "9:16") as AspectRatio;
  const style = pick(CHARACTER_STYLES, form.get("style"), "3d-animated");
  const title = String(form.get("title") ?? "").trim().slice(0, 100);
  const makeImages = form.get("makeImages") === "on";

  await connectDB();
  const requested = [...new Set(form.getAll("characterIds").map(String))].filter(isValidObjectId).slice(0, MAX_PROJECT_CHARACTERS);
  const characters = requested.length
    ? await Character.find({ _id: { $in: requested }, userId: session.userId }, { name: 1, dnaPrompt: 1 }).lean()
    : [];

  const project = await Project.create({
    userId: session.userId,
    title: title || "Voice video",
    idea: "Made from a voice recording.",
    genre: "custom",
    language,
    aspectRatio,
    style,
    source: "voice",
    characterIds: characters.map((c) => c._id),
    voice: { mode: "recording" },
  });
  const id = String(project._id);

  try {
    // 1. Keep the recording and check it.
    const name = `recording-${Date.now()}-${randomBytes(3).toString("hex")}${ext}`;
    const key = projectFileKey(id, "recording", name);
    await saveFile(key, Buffer.from(await file.arrayBuffer()));
    const fullPath = path.join(process.cwd(), "storage", key);
    const info = await probe(fullPath).catch(() => null);
    if (!info?.hasAudio) throw new UserError("This file has no audio we can read.");
    if (info.duration < 2) throw new UserError("The recording is too short (at least 2 seconds).");
    if (info.duration > MAX_VOICE_SECONDS) throw new UserError(`The recording is too long (max ${MAX_VOICE_SECONDS / 60} minutes for now).`);

    // 2. What was said, and when.
    const transcript = await transcribe(fullPath, language, language === "roman-urdu" ? ROMAN_URDU_HINT : "");
    const timed = scenesFromTranscript(transcript, info.duration);
    if (!timed.length) throw new UserError("No speech was found in this recording.");

    // 3. What to show for each part.
    const plan = await planVisuals(timed, {
      characters: characters.map((c) => ({ name: c.name, look: dnaForScene(c.dnaPrompt) })),
      style,
      aspectRatio,
    });
    const totalSeconds = Math.round(info.duration);
    await Project.updateOne(
      { _id: id },
      {
        $set: {
          title: title || plan.title,
          status: "scripting",
          targetSeconds: totalSeconds,
          "voice.recordingFile": name,
          "voice.recordingDuration": info.duration,
          "voice.transcript": transcript,
          "voice.transcriptFile": name,
          script: {
            title: title || plan.title,
            logline: plan.logline,
            instructions: "",
            generatedAt: new Date(),
            scenes: timed.map((s, i) => ({
              durationSec: Math.round((s.end - s.start) * 100) / 100,
              visual: plan.visuals[i].visual,
              camera: plan.visuals[i].camera,
              motion: plan.visuals[i].motion,
              dialogue: [{ speaker: "Narrator", line: s.text }],
            })),
          },
        },
      },
    );

    // 4. Optional: draw a keyframe for every scene (1 credit each), a few at a time.
    let keyframes = 0;
    const errors: string[] = [];
    if (makeImages) {
      const credits = (await User.findById(session.userId, { credits: 1 }).lean())?.credits ?? 0;
      if (credits < timed.length * IMAGE_CREDIT_COST) {
        errors.push(`Not enough credits for ${timed.length} images. Make them later from the project page.`);
      } else {
        const fresh = await Project.findById(id, { "script.scenes._id": 1 }).lean();
        const queue = (fresh?.script?.scenes ?? []).map((s) => String(s._id));
        const worker = async () => {
          for (let sceneId = queue.shift(); sceneId; sceneId = queue.shift()) {
            const r = await generateSceneKeyframe(session.userId, id, sceneId);
            if (r.ok) keyframes++;
            else errors.push(r.error);
          }
        };
        await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
      }
    }

    revalidatePath("/projects");
    revalidatePath("/", "layout");
    return Response.json({ projectId: id, scenes: timed.length, keyframes, error: errors[0] ?? null });
  } catch (error) {
    // Nothing useful was made: remove the half-built project.
    await Project.deleteOne({ _id: id });
    await removeFolder(`projects/${id}`);
    if (error instanceof UserError) return fail(error.message);
    console.error("[voice-to-video]", error);
    return fail(error instanceof Error ? error.message : "Something went wrong.", 500);
  }
}

class UserError extends Error {}
