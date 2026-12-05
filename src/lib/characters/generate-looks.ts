import "server-only";
import { imageAI, keyframeAI, REFERENCE_SIZE } from "../ai/image";
import { resizeToJpeg } from "../media/resize";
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
 * Generates `count` images in parallel and saves the ones that worked.
 * and refunds the ones that failed. The caller must already have checked that the user owns the character.
 */
/** Added in front of the prompt when a sample picture is used as the reference. */
export const SAMPLE_PROMPT =
  "Draw the same character as in the reference image: same species, face, eye colour, fur or hair colours, outfit and accessories. Only this one character.";

export async function generateLooks(
  userId: string,
  characterId: string,
  prompt: string,
  count: number,
  sample?: Buffer | null, // the creator's sample picture: the looks are drawn from it
): Promise<GenerateResult> {
  const batch = Date.now();
  const reference = sample ? await resizeToJpeg(sample, REFERENCE_SIZE) : null;
  const draw = () =>
    reference
      ? keyframeAI.generate(`${SAMPLE_PROMPT} ${prompt}`, { references: [reference], width: 1024, height: 1024 })
      : imageAI.generate(prompt);
  const results = await runLimited(count, CONCURRENCY, async (i) => {
    const { data, mimeType, provider } = await withRetry(draw);
    const file = `${batch}-${i}.${mimeType === "image/png" ? "png" : "jpg"}`;
    await saveFile(`characters/${characterId}/${file}`, data);
    return { file, prompt, provider };
  });

  const saved = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = results.length - saved.length;

  if (saved.length) {
    await connectDB();
    await Character.updateOne({ _id: characterId, userId }, { $push: { images: { $each: saved } }, $set: { dnaPrompt: prompt } });
  }

  const firstError = results.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
  const reason = firstError instanceof Error ? firstError.message.replace(/\.+$/, "") : "";
  const error = !failed
    ? undefined
    : failed === count
      ? `${reason || "Image generation failed"}.`
      : `${failed} of ${count} images failed${reason ? `: ${reason}` : ""}.`;
  return { added: saved.length, error };
}
