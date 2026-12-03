import "server-only";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { isValidObjectId } from "mongoose";
import { speak } from "../ai/tts";
import { VOICES, type Language } from "../constants";
import { connectDB } from "../db";
import { ffmpeg, probe } from "../media/ffmpeg";
import { Character } from "../models/Character";
import { Project, type SceneDoc, type VoiceLine } from "../models/Project";
import { removeFile, saveFile } from "../storage";

export const voiceKey = (projectId: string, file: string) => `projects/${projectId}/voice/${file}`;

/** Silence between two lines in the same scene (seconds). */
const LINE_GAP = 0.25;

const MALE = VOICES.filter((v) => v.gender === "male" && v.value !== "Charon").map((v) => v.value);

/** Everyone who speaks in the script, in order of first appearance. */
export function speakersOf(scenes: Pick<SceneDoc, "dialogue">[]) {
  const seen = new Set<string>();
  for (const s of scenes) for (const d of s.dialogue ?? []) seen.add(d.speaker);
  return [...seen];
}

/** The saved voice cast, with a default voice for any speaker not set yet. */
export function resolveCast(
  speakers: string[],
  saved: { speaker: string; voice: string }[],
  characterVoices: Map<string, string> = new Map(), // character name -> its saved voice
) {
  const map = new Map(saved.map((c) => [c.speaker, c.voice]));
  let next = 0;
  return speakers.map((speaker) => {
    const voice =
      map.get(speaker) ??
      characterVoices.get(speaker.toLowerCase()) ??
      (speaker.toLowerCase() === "narrator" ? "Charon" : MALE[next++ % MALE.length]);
    return { speaker, voice };
  });
}

/** Saved voices of the project's characters, keyed by lower-case name. */
export async function characterVoices(userId: string, characterIds: unknown[]) {
  const docs = await Character.find({ _id: { $in: characterIds }, userId, voice: { $ne: null } }, { name: 1, voice: 1 }).lean();
  return new Map(docs.map((d) => [d.name.toLowerCase(), d.voice as string]));
}

export type VoiceBatchResult = { voiced: number; usedBackup: boolean; errors: string[] };

/**
 * Makes one voice file per scene from its dialogue (each line spoken by that speaker's voice).
 * Scenes without dialogue get their voice cleared. Checks that the project belongs to the user.
 */
export async function generateProjectVoices(userId: string, projectId: string): Promise<VoiceBatchResult> {
  if (!isValidObjectId(projectId)) throw new Error("Project not found.");
  await connectDB();
  const project = await Project.findOne({ _id: projectId, userId }, { language: 1, script: 1, voice: 1, characterIds: 1 }).lean();
  if (!project?.script) throw new Error("Write a script first.");

  const language = (project.language ?? "roman-urdu") as Language;
  const voices = await characterVoices(userId, project.characterIds ?? []);
  const cast = new Map(resolveCast(speakersOf(project.script.scenes), project.voice?.cast ?? [], voices).map((c) => [c.speaker, c.voice]));
  const work = await mkdtemp(path.join(tmpdir(), "studio-voice-"));
  const result: VoiceBatchResult = { voiced: 0, usedBackup: false, errors: [] };
  let preferBackup = false;

  try {
    for (const scene of project.script.scenes) {
      const sceneId = String(scene._id);
      const lines = (scene.dialogue ?? []).filter((d) => d.line.trim());
      try {
        let update: { voiceFile: string | null; voiceDuration: number | null; voiceLines: VoiceLine[] } = {
          voiceFile: null,
          voiceDuration: null,
          voiceLines: [],
        };

        if (lines.length) {
          // 1. Speak every line and convert it to the same WAV format.
          const parts: { file: string; duration: number; text: string }[] = [];
          for (const [i, line] of lines.entries()) {
            const spoken = await speak(line.line, cast.get(line.speaker) ?? "Fenrir", language, { preferBackup });
            if (spoken.rateLimited) preferBackup = true; // stop asking Gemini for the rest of this batch
            if (spoken.provider.startsWith("edge")) result.usedBackup = true;
            const raw = path.join(work, `${sceneId}-${i}-raw.${spoken.format}`); // never the same name as the WAV below
            const wav = path.join(work, `${sceneId}-${i}.wav`);
            await writeFile(raw, spoken.audio);
            await ffmpeg(["-i", raw, "-ar", "24000", "-ac", "1", wav]);
            parts.push({ file: wav, duration: (await probe(wav)).duration, text: line.line });
          }

          // 2. Join the lines with a short pause and remember when each one is spoken.
          const out = path.join(work, `${sceneId}.wav`);
          const inputs = parts.flatMap((p) => ["-i", p.file]);
          const padded = parts.map((_, i) => `[${i}:a]apad=pad_dur=${LINE_GAP}[a${i}]`).join(";");
          const joined = `${parts.map((_, i) => `[a${i}]`).join("")}concat=n=${parts.length}:v=0:a=1[out]`;
          await ffmpeg([...inputs, "-filter_complex", `${padded};${joined}`, "-map", "[out]", "-ar", "24000", "-ac", "1", out]);

          let t = 0;
          const voiceLines = parts.map((p) => {
            const line = { text: p.text, start: round(t), end: round(t + p.duration) };
            t += p.duration + LINE_GAP;
            return line;
          });
          const file = `${sceneId}-${Date.now()}.wav`;
          await saveFile(voiceKey(projectId, file), await readFile(out));
          update = { voiceFile: file, voiceDuration: round((await probe(out)).duration), voiceLines };
        }

        const res = await Project.updateOne(
          { _id: projectId, userId, "script.scenes._id": sceneId },
          {
            $set: {
              "script.scenes.$.voiceFile": update.voiceFile,
              "script.scenes.$.voiceDuration": update.voiceDuration,
              "script.scenes.$.voiceLines": update.voiceLines,
            },
          },
        );
        if (res.matchedCount && scene.voiceFile) await removeFile(voiceKey(projectId, scene.voiceFile));
        if (update.voiceFile) result.voiced++;
      } catch (error) {
        result.errors.push(error instanceof Error ? error.message : String(error));
      }
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  return result;
}

const round = (n: number) => Math.round(n * 1000) / 1000;
