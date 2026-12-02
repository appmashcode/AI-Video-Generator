import "server-only";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import mongoose from "mongoose";
import { FREE_NEURONS_PER_DAY, hoursUntilReset, todayUsage } from "./ai/image-usage";
import { textAI } from "./ai/text";
import { connectDB } from "./db";
import { env } from "./env";

const run = promisify(execFile);

export type CheckResult = { ok: boolean; detail: string; ms: number };

async function timed(fn: () => Promise<string>): Promise<CheckResult> {
  const start = Date.now();
  try {
    return { ok: true, detail: await fn(), ms: Date.now() - start };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, detail: message.slice(0, 300), ms: Date.now() - start };
  }
}

export const checkDatabase = () =>
  timed(async () => {
    await connectDB();
    await mongoose.connection.db!.admin().ping();
    return `Connected to "${mongoose.connection.name}"`;
  });

export const checkGemini = () =>
  timed(async () => {
    const reply = await textAI.generate("Reply with exactly the word: OK", { timeoutMs: 20_000 });
    return `Replied "${reply.slice(0, 20)}"`;
  });

export const checkGroq = () =>
  timed(async () => {
    const key = env().GROQ_API_KEY;
    if (!key) throw new Error("GROQ_API_KEY is not set (captions will use local Whisper later)");
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Groq returned ${res.status}`);
    const data: { data: { id: string }[] } = await res.json();
    const whisper = data.data.map((m) => m.id).filter((id) => id.includes("whisper"));
    return whisper.length ? `Whisper models: ${whisper.join(", ")}` : "Key works, but no Whisper model listed";
  });

export const checkCloudflare = () =>
  timed(async () => {
    const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = env();
    if (!account || !token) throw new Error("CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN are not set in .env.local");
    // Verifying the token is free; it does not use any image quota.
    const res = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    const data: { success?: boolean; result?: { status?: string } } = await res.json();
    if (!data.success) throw new Error(`Token check failed (HTTP ${res.status})`);
    return `Token ${data.result?.status ?? "ok"}. Looks: flux-1-schnell, keyframes: flux-2-klein-4b`;
  });

/** Today's estimated use of the free Cloudflare allowance. Makes no API call. */
export const checkImageAllowance = () =>
  timed(async () => {
    const usage = await todayUsage();
    const reset = `resets in ${Math.ceil(hoursUntilReset())}h`;
    const backup = env().GEMINI_IMAGES === "on" ? "Gemini backup is on" : "No backup (set GEMINI_IMAGES=on after enabling billing)";
    if (usage.exhausted) throw new Error(`Used up for today (${usage.images} images), ${reset}. ${backup}.`);
    const left = Math.max(0, FREE_NEURONS_PER_DAY - usage.neurons);
    return `~${usage.neurons.toLocaleString()} of ${FREE_NEURONS_PER_DAY.toLocaleString()} free neurons used today (${usage.images} images). About ${Math.floor(left / 110)} keyframes or ${Math.floor(left / 58)} looks left, ${reset}. ${backup}.`;
  });

export const checkFfmpeg = () =>
  timed(async () => {
    const { stdout } = await run(env().FFMPEG_PATH, ["-version"], { timeout: 10_000, windowsHide: true });
    return stdout.split("\n")[0].split(" Copyright")[0];
  });
