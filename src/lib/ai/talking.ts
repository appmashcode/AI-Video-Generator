import "server-only";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { env } from "../env";
import { ffmpeg } from "../media/ffmpeg";

/**
 * Talking clips on the local GPU (free): JoyVASA animates the face in a still image so it speaks
 * the given audio. Only the face and head move; the rest of the image stays still.
 */

export function talkingAvailable() {
  const e = env();
  return !!e.LOCAL_AI_PYTHON && !!e.JOYVASA_DIR && existsSync(e.LOCAL_AI_PYTHON) && existsSync(path.join(e.JOYVASA_DIR, "inference.py"));
}

/** Longest a single clip may take before it is stopped (model load + generation on a GTX 1070). */
const TIMEOUT_MS = 20 * 60_000;

// One job at a time: the GPU has 8 GB and two jobs at once would run out of memory.
let queue: Promise<unknown> = Promise.resolve();

export function makeTalkingClip(input: { image: string; audio: string; output: string }): Promise<void> {
  const job = queue.then(() => run(input));
  queue = job.catch(() => undefined);
  return job;
}

async function run({ image, audio, output }: { image: string; audio: string; output: string }) {
  const e = env();
  if (!talkingAvailable()) throw new Error("Local talking clips are not set up (LOCAL_AI_PYTHON / JOYVASA_DIR).");

  const work = path.join(os.tmpdir(), `talk-${process.pid}-${Date.now()}`);
  const outDir = path.join(work, "out");
  await mkdir(outDir, { recursive: true });
  try {
    // JoyVASA names its output after the inputs, and reads audio most reliably as 16 kHz mono WAV.
    const ref = path.join(work, "ref.png");
    const wav = path.join(work, "voice.wav");
    await ffmpeg(["-i", image, "-frames:v", "1", ref]);
    await ffmpeg(["-i", audio, "-ac", "1", "-ar", "16000", wav]);

    await python(e.LOCAL_AI_PYTHON, e.JOYVASA_DIR, [
      "inference.py",
      "-r", ref,
      "-a", wav,
      "-o", outDir,
      "--animation_mode", "human",
      "--cfg_scale", "2.0",
      // Find the face in a full scene, animate it, and paste it back into the whole image.
      // (JoyVASA only pastes back when stitching is on too.)
      "--flag_do_crop",
      "--flag_pasteback",
      "--flag_stitching",
    ]);

    const made = (await readdir(outDir)).find((f) => f.endsWith(".mp4") && !f.endsWith("_temp.mp4"));
    if (!made) throw new Error("JoyVASA finished without a video. The face may not have been found in the keyframe.");
    // Clean H.264 with even sizes and no sound (the scene's voice is mixed in at render time).
    await ffmpeg(["-i", path.join(outDir, made), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", output]);
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}

function python(exe: string, cwd: string, args: string[]) {
  const ffmpegDir = path.dirname(env().FFMPEG_PATH);
  return new Promise<void>((resolve, reject) => {
    const proc = spawn(exe, args, {
      cwd,
      windowsHide: true,
      env: {
        ...process.env,
        PATH: `${ffmpegDir}${path.delimiter}${process.env.PATH ?? ""}`,
        PYTHONIOENCODING: "utf-8",
        HF_HUB_OFFLINE: "1",
      },
    });
    let log = "";
    const keep = (c: Buffer) => {
      log = (log + c.toString()).slice(-6000);
    };
    proc.stdout.on("data", keep);
    proc.stderr.on("data", keep);
    const timer = setTimeout(() => proc.kill(), TIMEOUT_MS);
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Could not start Python: ${err.message}`));
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve();
      const lastError = log
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /error|exception/i.test(l) && !/onnxruntime|provider_bridge|LoadLibrary/i.test(l))
        .pop();
      reject(new Error(code === null ? "Took too long and was stopped." : `JoyVASA failed: ${lastError ?? `exit code ${code}`}`));
    });
  });
}
