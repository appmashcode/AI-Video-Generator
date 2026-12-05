import "server-only";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../env";
import { ffmpeg } from "../media/ffmpeg";
import { onGpuRelease, withGpu } from "./gpu";

/**
 * Image-to-video on the local GPU (free): Wan 2.2 TI2V 5B (GGUF) running in ComfyUI.
 * The app starts ComfyUI when a clip is needed and stops it after a few idle minutes,
 * so the GPU is free for talking clips and other work.
 */

const PORT = 8188;
const BASE = `http://127.0.0.1:${PORT}`;
const IDLE_MS = 10 * 60_000;
const START_TIMEOUT_MS = 3 * 60_000;
const JOB_TIMEOUT_MS = 90 * 60_000; // slow on a GTX 1070
export const LOCAL_VIDEO_FPS = 24; // Wan 2.2 5B is made for 24 fps

export const LOCAL_VIDEO_MODEL = {
  unet: "Wan2.2-TI2V-5B-Q4_K_M.gguf",
  clip: "umt5-xxl-encoder-Q4_K_M.gguf",
  vae: "wan2.2_vae.safetensors",
};

export function localVideoAvailable() {
  const e = env();
  const models = path.join(e.LOCAL_VIDEO_MODELS_DIR || "", LOCAL_VIDEO_MODEL.unet);
  return !!e.COMFYUI_PYTHON && !!e.COMFYUI_DIR && existsSync(e.COMFYUI_PYTHON) && existsSync(path.join(e.COMFYUI_DIR, "main.py")) && existsSync(models);
}

const state = globalThis as unknown as { __comfy?: { proc: ChildProcess | null; idle?: NodeJS.Timeout; log: string; stopped?: boolean } };
state.__comfy ??= { proc: null, log: "" };
const shared = state.__comfy;
onGpuRelease("video", () => {
  shared.proc?.kill();
  shared.proc = null;
});

async function alive() {
  try {
    const res = await fetch(`${BASE}/system_stats`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureServer() {
  if (await alive()) return;
  const e = env();
  if (!shared.proc) {
    shared.log = "";
    const proc = spawn(e.COMFYUI_PYTHON, ["-u", "main.py", "--listen", "127.0.0.1", "--port", String(PORT), "--disable-auto-launch", "--disable-metadata"], {
      cwd: e.COMFYUI_DIR,
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: "utf-8", HF_HUB_OFFLINE: "1" },
    });
    const keep = (c: Buffer) => {
      shared.log = (shared.log + c.toString()).slice(-8000);
    };
    proc.stdout?.on("data", keep);
    proc.stderr?.on("data", keep);
    proc.on("exit", () => {
      if (shared.proc === proc) shared.proc = null;
    });
    proc.on("error", () => undefined);
    shared.proc = proc;
  }
  const started = Date.now();
  while (Date.now() - started < START_TIMEOUT_MS) {
    if (await alive()) return;
    if (!shared.proc) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  const tail = shared.log.split(/\r?\n/).filter((l) => /error|exception/i.test(l)).pop();
  throw new Error(`ComfyUI did not start. ${tail ?? ""}`.trim());
}

function stopLater() {
  if (shared.idle) clearTimeout(shared.idle);
  shared.idle = setTimeout(() => {
    shared.proc?.kill();
    shared.proc = null;
  }, IDLE_MS);
}

/** The Wan 2.2 image-to-video graph in ComfyUI's API format. Frames are saved as PNGs and joined with FFmpeg. */
function graph(opts: { image: string; prompt: string; negative: string; width: number; height: number; frames: number; seed: number; prefix: string }) {
  return {
    "1": { class_type: "UnetLoaderGGUF", inputs: { unet_name: LOCAL_VIDEO_MODEL.unet } },
    "2": { class_type: "CLIPLoaderGGUF", inputs: { clip_name: LOCAL_VIDEO_MODEL.clip, type: "wan" } },
    "3": { class_type: "VAELoader", inputs: { vae_name: LOCAL_VIDEO_MODEL.vae } },
    "4": { class_type: "CLIPTextEncode", inputs: { clip: ["2", 0], text: opts.prompt } },
    "5": { class_type: "CLIPTextEncode", inputs: { clip: ["2", 0], text: opts.negative } },
    "6": { class_type: "LoadImage", inputs: { image: opts.image } },
    "7": {
      class_type: "Wan22ImageToVideoLatent",
      inputs: { vae: ["3", 0], width: opts.width, height: opts.height, length: opts.frames, batch_size: 1, start_image: ["6", 0] },
    },
    "8": { class_type: "ModelSamplingSD3", inputs: { model: ["1", 0], shift: 8 } },
    "9": {
      class_type: "KSampler",
      inputs: {
        model: ["8", 0], positive: ["4", 0], negative: ["5", 0], latent_image: ["7", 0],
        seed: opts.seed, steps: 20, cfg: 5, sampler_name: "uni_pc", scheduler: "simple", denoise: 1,
      },
    },
    // Tiled: the full decode doesn't fit in 8 GB and ComfyUI then falls back to the (much slower) CPU.
    "10": { class_type: "VAEDecodeTiled", inputs: { samples: ["9", 0], vae: ["3", 0], tile_size: 256, overlap: 32, temporal_size: 32, temporal_overlap: 4 } },
    "11": { class_type: "SaveImage", inputs: { images: ["10", 0], filename_prefix: opts.prefix } },
  };
}

type Progress = (fraction: number, step: string) => void | Promise<void>;

async function run(input: { image: string; prompt: string; seconds: number; portrait: boolean; output: string; onProgress?: Progress }) {
  // Stopped while waiting for the GPU.
  if (shared.stopped) {
    shared.stopped = false;
    throw new StoppedError();
  }
  await ensureServer();
  if (shared.idle) clearTimeout(shared.idle);
  try {
    // Upload the keyframe.
    const form = new FormData();
    form.append("image", new Blob([new Uint8Array(await readFile(input.image))]), `studio-${Date.now()}.png`);
    form.append("overwrite", "true");
    const up = await fetch(`${BASE}/upload/image`, { method: "POST", body: form });
    if (!up.ok) throw new Error(`ComfyUI upload failed (${up.status}).`);
    const uploaded = (await up.json()) as { name: string };

    // Wan 2.2 5B: sizes in steps of 32; length = 4n + 1 frames.
    const [width, height] = input.portrait ? [480, 832] : [832, 480];
    const frames = Math.min(121, Math.max(25, Math.round((input.seconds * LOCAL_VIDEO_FPS) / 4) * 4 + 1));
    const prefix = `studio/clip-${Date.now()}`;
    const clientId = `studio-${Date.now()}`;

    // Step progress arrives on the websocket.
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?clientId=${clientId}`);
    ws.addEventListener("message", (ev) => {
      if (typeof ev.data !== "string") return;
      try {
        const msg = JSON.parse(ev.data) as { type: string; data: { value?: number; max?: number; node?: string | null } };
        if (msg.type === "progress" && msg.data.max) void input.onProgress?.(msg.data.value! / msg.data.max, "Animating");
        if (msg.type === "executing" && msg.data.node === "10") void input.onProgress?.(1, "Finishing");
      } catch {
        // ignore
      }
    });

    const queued = await fetch(`${BASE}/prompt`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        prompt: graph({
          image: uploaded.name,
          prompt: input.prompt,
          negative: "blurry, low quality, static image, frozen, distorted face, deformed body, extra limbs, extra fingers, flicker, text, subtitles, watermark, logo",
          width,
          height,
          frames,
          seed: Math.floor(Math.random() * 2 ** 31),
          prefix,
        }),
      }),
    });
    const queuedBody = (await queued.json()) as { prompt_id?: string; error?: { message?: string }; node_errors?: unknown };
    if (!queued.ok || !queuedBody.prompt_id) {
      ws.close();
      throw new Error(`ComfyUI refused the job: ${queuedBody.error?.message ?? queued.status} ${JSON.stringify(queuedBody.node_errors ?? "").slice(0, 200)}`);
    }

    // Wait for the result.
    const started = Date.now();
    let images: { filename: string; subfolder: string }[] = [];
    try {
      while (Date.now() - started < JOB_TIMEOUT_MS) {
        await new Promise((r) => setTimeout(r, 3000));
        if (shared.stopped) {
          shared.stopped = false;
          throw new StoppedError();
        }
        if (!shared.proc && !(await alive())) throw new Error("ComfyUI stopped while making the clip (maybe out of memory).");
        const res = await fetch(`${BASE}/history/${queuedBody.prompt_id}`);
        const history = (await res.json()) as Record<string, { status?: { status_str?: string; messages?: [string, { exception_message?: string }][] }; outputs?: Record<string, { images?: { filename: string; subfolder: string }[] }> }>;
        const entry = history[queuedBody.prompt_id];
        if (!entry) continue;
        if (entry.status?.messages?.some((m) => m[0] === "execution_interrupted")) throw new StoppedError();
        if (entry.status?.status_str === "error") {
          const err = entry.status.messages?.find((m) => m[0] === "execution_error")?.[1]?.exception_message;
          throw new Error(`The video model failed: ${(err ?? "unknown error").trim().slice(0, 200)}`);
        }
        images = entry.outputs?.["11"]?.images ?? [];
        if (images.length) break;
      }
    } finally {
      ws.close();
    }
    if (!images.length) throw new Error("The clip took too long and was stopped.");

    // Join the frames into an MP4.
    const out = path.join(env().COMFYUI_DIR, "output");
    const list = path.join(out, `${prefix}-frames.txt`);
    await writeFile(list, images.map((i) => `file '${path.join(out, i.subfolder, i.filename).replace(/\\/g, "/")}'\nduration ${1 / LOCAL_VIDEO_FPS}`).join("\n"));
    await ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-r", String(LOCAL_VIDEO_FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-an", input.output]);
    const { rm } = await import("node:fs/promises");
    await Promise.all([list, ...images.map((i) => path.join(out, i.subfolder, i.filename))].map((f) => rm(f, { force: true })));
  } finally {
    shared.stopped = false; // a stop that came too late (clip already made) must not stop the next one
    stopLater();
  }
}

/** Thrown when the creator stopped the clip. */
export class StoppedError extends Error {
  constructor() {
    super("Stopped.");
  }
}

/** Stops the clip being made now (ComfyUI keeps running for the next one). */
export async function stopLocalVideo() {
  shared.stopped = true;
  await fetch(`${BASE}/queue`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clear: true }) }).catch(() => undefined);
  await fetch(`${BASE}/interrupt`, { method: "POST" }).catch(() => undefined);
}

/** Animates a keyframe into a short clip (one job at a time). */
export function animateImage(input: { image: string; prompt: string; seconds: number; portrait: boolean; output: string; onProgress?: Progress }): Promise<void> {
  return withGpu("video", () => run(input));
}
