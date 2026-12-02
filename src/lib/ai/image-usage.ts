import "server-only";
import { connectDB } from "../db";
import { ImageUsage } from "../models/ImageUsage";

/** Free Workers AI allowance per UTC day. */
export const FREE_NEURONS_PER_DAY = 10_000;

/**
 * Neuron estimates from Cloudflare's published per-model prices ($0.011 per 1,000 neurons).
 * They are estimates: Cloudflare does not report usage per request.
 */
const tiles = (w: number, h: number) => Math.ceil(w / 512) * Math.ceil(h / 512);

export const estimateNeurons = {
  /** FLUX.1 [schnell]: 4.80 neurons per 512x512 tile + 9.60 per step. */
  flux1Schnell: (width: number, height: number, steps: number) => tiles(width, height) * 4.8 + steps * 9.6,
  /** FLUX.2 [klein] 4B: 26.05 per output tile + ~5.4 per input tile. */
  flux2Klein4b: (width: number, height: number, refs: { width: number; height: number }[]) =>
    tiles(width, height) * 26.05 + refs.reduce((n, r) => n + tiles(r.width, r.height) * 5.36, 0),
  /** FLUX.2 [klein] 9B: $0.015 for the first megapixel, $0.002 per extra or input megapixel. */
  flux2Klein9b: (width: number, height: number, refs: { width: number; height: number }[]) => {
    const mp = (width * height) / 1_048_576;
    const inputMp = refs.reduce((n, r) => n + (r.width * r.height) / 1_048_576, 0);
    const dollars = 0.015 + Math.max(0, mp - 1) * 0.002 + inputMp * 0.002;
    return (dollars / 0.011) * 1000;
  },
};

export const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);

export async function todayUsage() {
  await connectDB();
  const doc = await ImageUsage.findOne({ day: utcDay() }).lean();
  return { neurons: Math.round(doc?.neurons ?? 0), images: doc?.images ?? 0, exhausted: !!doc?.exhausted };
}

export async function recordUsage(neurons: number) {
  await connectDB();
  await ImageUsage.updateOne({ day: utcDay() }, { $inc: { neurons, images: 1 } }, { upsert: true });
}

export async function markExhausted() {
  await connectDB();
  await ImageUsage.updateOne({ day: utcDay() }, { $set: { exhausted: true } }, { upsert: true });
}

/** True when Cloudflare already said "allowance used up" today, so we skip it instead of waiting for an error. */
export async function cloudflareExhausted() {
  return (await todayUsage()).exhausted;
}

/** Cloudflare's error for a used-up daily allowance. */
export const isQuotaError = (message: string) => /daily free allocation|neurons|4006/i.test(message);

/** Hours until the allowance resets (00:00 UTC). */
export function hoursUntilReset(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(0, (next - now.getTime()) / 3_600_000);
}
