import "server-only";
import { imageAI } from "../ai/image";
import { IMAGE_CREDIT_COST } from "../constants";
import { refundCredits, spendCredits } from "../credits";
import { connectDB } from "../db";
import { Character } from "../models/Character";
import { saveFile } from "../storage";

export type GenerateResult = { added: number; error?: string };

// Requests run in parallel: the free image API sometimes queues a single request for 30s+,
// so waiting on them one by one would be slower. Raise or lower this to tune.
const CONCURRENCY = 4;

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    // A used-up daily limit will not fix itself in a second, so don't retry that.
    const limit = error instanceof Error && /free image limit/i.test(error.message);
    if (retries <= 0 || limit) throw error;
    return withRetry(fn, retries - 1);
  }
}

/** Runs task(0..count-1) with at most `limit` running at once; results keep their index order. */
async function runLimited<T>(count: number, limit: number, task: (i: number) => Promise<T>) {
  const results: PromiseSettledResult<T>[] = new Array(count);
  let next = 0;
  const worker = async () => {
    while (next < count) {
      const i = next++;
      try {
        results[i] = { status: "fulfilled", value: await task(i) };
      } catch (reason) {
        results[i] = { status: "rejected", reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, count) }, worker));
  return results;
}

/**
 * Charges credits up front, generates `count` images in parallel, saves the ones that worked
 * and refunds the ones that failed. The caller must already have checked that the user owns the character.
 */
export async function generateLooks(userId: string, characterId: string, prompt: string, count: number): Promise<GenerateResult> {
  const cost = count * IMAGE_CREDIT_COST;
  if (!(await spendCredits(userId, cost))) {
    return { added: 0, error: `Not enough credits: this needs ${cost}.` };
  }

  const batch = Date.now();
  const results = await runLimited(count, CONCURRENCY, async (i) => {
    const { data, mimeType, provider } = await withRetry(() => imageAI.generate(prompt));
    const file = `${batch}-${i}.${mimeType === "image/png" ? "png" : "jpg"}`;
    await saveFile(`characters/${characterId}/${file}`, data);
    return { file, prompt, provider };
  });

  const saved = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = results.length - saved.length;
  await refundCredits(userId, failed * IMAGE_CREDIT_COST);

  if (saved.length) {
    await connectDB();
    await Character.updateOne({ _id: characterId, userId }, { $push: { images: { $each: saved } }, $set: { dnaPrompt: prompt } });
  }

  const firstError = results.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
  const reason = firstError instanceof Error ? firstError.message.replace(/\.+$/, "") : "";
  const error = !failed
    ? undefined
    : failed === count
      ? `${reason || "Image generation failed"}. No credits were used.`
      : `${failed} of ${count} images failed${reason ? `: ${reason}` : ""}. Credits for those were refunded.`;
  return { added: saved.length, error };
}
