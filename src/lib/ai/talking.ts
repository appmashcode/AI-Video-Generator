import "server-only";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { env } from "../env";

/**
 * Talking faces on the local GPU (free): JoyVASA animates the face in a still image so it speaks
 * the given audio. Only the face and head move; the rest of the image stays still.
 *
 * A Python worker (scripts/local-ai/joyvasa_worker.py) keeps the models loaded between clips and
 * shuts down after a few idle minutes so the GPU memory is free again.
 */

const WORKER = path.join(process.cwd(), "scripts", "local-ai", "joyvasa_worker.py");
const IDLE_MS = 5 * 60_000;
const LOAD_TIMEOUT_MS = 5 * 60_000;
const JOB_TIMEOUT_MS = 15 * 60_000;

export function talkingAvailable() {
  const e = env();
  return !!e.LOCAL_AI_PYTHON && !!e.JOYVASA_DIR && existsSync(e.LOCAL_AI_PYTHON) && existsSync(path.join(e.JOYVASA_DIR, "inference.py")) && existsSync(WORKER);
}

type Pending = { resolve: (video: string) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };
type Worker = { proc: ChildProcessWithoutNullStreams; ready: Promise<void>; pending: Map<string, Pending>; idle?: NodeJS.Timeout; log: string };

// Kept on globalThis so dev reloads don't start a second worker.
const state = globalThis as unknown as { __joyvasa?: { worker: Worker | null; queue: Promise<unknown>; seq: number } };
state.__joyvasa ??= { worker: null, queue: Promise.resolve(), seq: 0 };
const shared = state.__joyvasa;

function startWorker(): Worker {
  const e = env();
  const ffmpegDir = path.dirname(e.FFMPEG_PATH);
  const proc = spawn(e.LOCAL_AI_PYTHON, ["-u", WORKER], {
    cwd: e.JOYVASA_DIR,
    windowsHide: true,
    env: { ...process.env, PATH: `${ffmpegDir}${path.delimiter}${process.env.PATH ?? ""}`, PYTHONIOENCODING: "utf-8", HF_HUB_OFFLINE: "1" },
  });
  const pending = new Map<string, Pending>();
  const worker: Worker = { proc, pending, log: "", ready: Promise.resolve() };

  worker.ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The talking-face models took too long to load.")), LOAD_TIMEOUT_MS);
    createInterface({ input: proc.stdout }).on("line", (line) => {
      let msg: { ready?: boolean; id?: string; ok?: boolean; video?: string; error?: string };
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (msg.ready) {
        clearTimeout(timer);
        return resolve();
      }
      const job = msg.id ? pending.get(msg.id) : undefined;
      if (!job) return;
      pending.delete(msg.id!);
      clearTimeout(job.timer);
      if (msg.ok && msg.video) job.resolve(msg.video);
      else job.reject(new Error(msg.error || "The talking clip failed."));
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      const error = new Error(`The talking-face worker stopped (${code ?? "killed"}). ${lastError(worker.log)}`.trim());
      reject(error);
      for (const job of pending.values()) {
        clearTimeout(job.timer);
        job.reject(error);
      }
      pending.clear();
      if (shared.worker === worker) shared.worker = null;
    });
  });
  worker.ready.catch(() => undefined);
  proc.on("error", () => undefined); // reported through "exit"
  proc.stderr.on("data", (c: Buffer) => {
    worker.log = (worker.log + c.toString()).slice(-6000);
  });
  return worker;
}

function lastError(log: string) {
  return (
    log
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /error|exception/i.test(l) && !/onnxruntime|provider_bridge|LoadLibrary/i.test(l))
      .pop() ?? ""
  );
}

async function request(job: { reference: string; audio: string; output_dir: string }): Promise<string> {
  if (!talkingAvailable()) throw new Error("Local talking clips are not set up (LOCAL_AI_PYTHON / JOYVASA_DIR).");
  const worker = (shared.worker ??= startWorker());
  if (worker.idle) clearTimeout(worker.idle);
  await worker.ready;
  const id = String(++shared.seq);
  try {
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        worker.pending.delete(id);
        worker.proc.kill(); // a stuck job would block every later one
        reject(new Error("The talking clip took too long and was stopped."));
      }, JOB_TIMEOUT_MS);
      worker.pending.set(id, { resolve, reject, timer });
      worker.proc.stdin.write(JSON.stringify({ id, ...job }) + "\n");
    });
  } finally {
    worker.idle = setTimeout(() => worker.proc.kill(), IDLE_MS);
  }
}

/**
 * Animates the face in `reference` so it speaks `audio` (16 kHz mono WAV works best).
 * Returns the path of the made video (same size as the image, with the audio). One job at a time.
 */
export function animateFace(input: { reference: string; audio: string; outputDir: string }): Promise<string> {
  const job = shared.queue.then(() => request({ reference: input.reference, audio: input.audio, output_dir: input.outputDir }));
  shared.queue = job.catch(() => undefined);
  return job;
}
