import "server-only";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import mongoose from "mongoose";
import { GEMINI_TEXT_MODELS as TEXT_MODELS } from "./ai/text";
import { connectDB } from "./db";
import { env } from "./env";
import { activeKeySet } from "./keysets";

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

/** Verifies the Gemini key by listing models: instant, and it uses none of the free generation quota. */
export const checkGemini = () =>
  timed(async () => {
    const key = (await activeKeySet()).gemini;
    if (!key) throw new Error("No Gemini key in the account in use");
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(15_000),
    });
    const data: { models?: { name: string }[]; error?: { message?: string } } = await res.json();
    if (!res.ok) throw new Error(`Key rejected (HTTP ${res.status}): ${data.error?.message ?? ""}`.slice(0, 200));
    const names = (data.models ?? []).map((m) => m.name.replace("models/", ""));
    const ready = TEXT_MODELS.filter((m) => names.includes(m));
    return ready.length ? `Key works. Script models: ${ready.join(", ")}` : "Key works, but the script models are not listed for it";
  });

export const checkGroq = () =>
  timed(async () => {
    const key = (await activeKeySet()).groq;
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
    const { cloudflareAccount: account, cloudflareToken: token } = await activeKeySet();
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

export const checkFfmpeg = () =>
  timed(async () => {
    const { stdout } = await run(env().FFMPEG_PATH, ["-version"], { timeout: 10_000, windowsHide: true });
    return stdout.split("\n")[0].split(" Copyright")[0];
  });
