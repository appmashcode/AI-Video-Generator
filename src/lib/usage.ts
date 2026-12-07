import "server-only";
import { connectDB } from "./db";
import { ApiUsage } from "./models/ApiUsage";

/** Services whose use is tracked per key set and UTC day. */
export type Service = "cloudflare" | "gemini-text" | "gemini-tts" | "gemini-image" | "groq" | "groq-text";

export const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);

/** Hours until the daily reset at 00:00 UTC (Cloudflare's free allowance resets then). */
export function hoursUntilReset(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(0, (next - now.getTime()) / 3_600_000);
}

/** Adds one request (and `amount` units) for today. Never throws: tracking must not break generation. */
export async function recordUsage(keyset: string, service: Service, amount: number, limits?: Record<string, string>) {
  try {
    await connectDB();
    await ApiUsage.updateOne(
      { day: utcDay(), keyset, service },
      { $inc: { amount, requests: 1 }, ...(limits ? { $set: { limits } } : {}) },
      { upsert: true },
    );
  } catch (error) {
    console.warn("[usage] could not record:", error instanceof Error ? error.message : error);
  }
}

/** Notes that the service refused because of a limit; `exhausted` = used up for the rest of the day. */
export async function recordLimit(keyset: string, service: Service, exhausted: boolean) {
  try {
    await connectDB();
    await ApiUsage.updateOne(
      { day: utcDay(), keyset, service },
      { $set: { limitedAt: new Date(), ...(exhausted ? { exhausted: true } : {}) } },
      { upsert: true },
    );
  } catch {}
}

export async function isExhausted(keyset: string, service: Service) {
  await connectDB();
  return !!(await ApiUsage.exists({ day: utcDay(), keyset, service, exhausted: true }));
}

export type ServiceUsage = {
  amount: number;
  requests: number;
  exhausted: boolean;
  limitedAt: string | null;
  limits: Record<string, string> | null;
};

/** Today's usage of every service for one key set. */
export async function usageToday(keyset: string): Promise<Record<Service, ServiceUsage>> {
  await connectDB();
  const docs = await ApiUsage.find({ day: utcDay(), keyset }).lean();
  const empty: ServiceUsage = { amount: 0, requests: 0, exhausted: false, limitedAt: null, limits: null };
  const result = { cloudflare: empty, "gemini-text": empty, "gemini-tts": empty, "gemini-image": empty, groq: empty } as Record<Service, ServiceUsage>;
  for (const d of docs) {
    result[d.service as Service] = {
      amount: Math.round(d.amount),
      requests: d.requests,
      exhausted: d.exhausted,
      limitedAt: d.limitedAt ? new Date(d.limitedAt).toISOString() : null,
      limits: (d.limits as Record<string, string> | null) ?? null,
    };
  }
  return result;
}
