import "server-only";
import { geminiImagesOn } from "../image-backup";
import { resizeToJpeg } from "../media/resize";
import { activeKeySet, type KeySet } from "../keysets";
import { hoursUntilReset, isExhausted, recordLimit, recordUsage } from "../usage";
import { estimateNeurons, isQuotaError } from "./image-usage";

/**
 * Image generation goes through a chain of providers: the first one that works is used.
 * 1. Cloudflare Workers AI (free daily allowance, settings tuned to use as little of it as possible)
 * 2. Gemini images ("Nano Banana"), only when switched on in Settings (or GEMINI_IMAGES=on). Google may
 *    want billing on the key for image output; without it the request is refused and the chain says so.
 */

export type GeneratedImage = { data: Buffer; mimeType: string; provider: string };

/** Character looks: prompt only. */
export interface ImageProvider {
  readonly name: string;
  generate(prompt: string): Promise<GeneratedImage>;
}

/** Keyframes: prompt + reference images, so characters stay the same. */
export interface ReferenceImageProvider {
  readonly name: string;
  generate(prompt: string, options: { references: Buffer[]; width: number; height: number }): Promise<GeneratedImage>;
}

/** Most reference images Flux 2 accepts (input_image_0 to input_image_3). */
export const MAX_REFERENCES = 4;
/** Flux 2 on Workers AI needs every reference image smaller than 512x512. */
export const REFERENCE_SIZE = 448;

/** A provider that is out of quota (or switched off); the chain moves on without counting it as broken. */
class UnavailableError extends Error {
  constructor(
    message: string,
    readonly quota = false,
  ) {
    super(message);
  }
}

// ---------- Cloudflare Workers AI ----------

async function cloudflareRun(keys: KeySet, model: string, body: FormData | object, timeoutMs = 60_000) {
  const { cloudflareAccount: account, cloudflareToken: token } = keys;
  if (!account || !token) throw new UnavailableError("Cloudflare is not set up");
  if (await isExhausted(keys.id, "cloudflare")) throw new UnavailableError("Cloudflare free allowance used up today", true);

  const isForm = body instanceof FormData;
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...(isForm ? {} : { "content-type": "application/json" }) },
    body: isForm ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await res.json().catch(() => null);
  if (res.ok && json?.success && json.result?.image) return Buffer.from(json.result.image, "base64");

  const message: string = json?.errors?.[0]?.message ?? `HTTP ${res.status}`;
  if (isQuotaError(message)) {
    await recordLimit(keys.id, "cloudflare", true);
    throw new UnavailableError("Cloudflare free allowance used up today", true);
  }
  throw new Error(`Cloudflare ${model.split("/").pop()}: ${message}`);
}

/** FLUX.1 [schnell] at 4 steps: the model's recommended setting, and half the cost of 8 steps. */
const LOOK_STEPS = 4;

const cloudflareLooks: ImageProvider = {
  name: "cloudflare/flux-1-schnell",
  async generate(prompt) {
    const keys = await activeKeySet();
    const data = await cloudflareRun(keys, "@cf/black-forest-labs/flux-1-schnell", { prompt: prompt.slice(0, 2048), steps: LOOK_STEPS }, 40_000);
    await recordUsage(keys.id, "cloudflare", estimateNeurons.flux1Schnell(1024, 1024, LOOK_STEPS));
    return { data, mimeType: "image/jpeg", provider: this.name };
  },
};

/**
 * FLUX.2 [klein] 4B is used for keyframes: it keeps characters consistent and costs about
 * 12x less than the 9B model. 9B is only tried if 4B fails for a reason other than quota.
 */
const cloudflareKeyframes: ReferenceImageProvider = {
  name: "cloudflare/flux-2-klein",
  async generate(prompt, { references, width, height }) {
    const refs = references.slice(0, MAX_REFERENCES);
    const refSizes = refs.map(() => ({ width: REFERENCE_SIZE, height: REFERENCE_SIZE }));
    const form = () => {
      const f = new FormData();
      f.append("prompt", prompt.slice(0, 2048));
      f.append("width", String(width));
      f.append("height", String(height));
      refs.forEach((ref, i) => f.append(`input_image_${i}`, new Blob([new Uint8Array(ref)], { type: "image/jpeg" }), `ref-${i}.jpg`));
      return f;
    };
    const keys = await activeKeySet();
    try {
      const data = await cloudflareRun(keys, "@cf/black-forest-labs/flux-2-klein-4b", form());
      await recordUsage(keys.id, "cloudflare", estimateNeurons.flux2Klein4b(width, height, refSizes));
      return { data, mimeType: "image/jpeg", provider: "cloudflare/flux-2-klein-4b" };
    } catch (error) {
      if (error instanceof UnavailableError) throw error;
      const data = await cloudflareRun(keys, "@cf/black-forest-labs/flux-2-klein-9b", form());
      await recordUsage(keys.id, "cloudflare", estimateNeurons.flux2Klein9b(width, height, refSizes));
      return { data, mimeType: "image/jpeg", provider: "cloudflare/flux-2-klein-9b" };
    }
  },
};

// ---------- Gemini images (optional backup) ----------

const GEMINI_IMAGE_MODELS = ["gemini-2.5-flash-image", "gemini-3.1-flash-image"];

function aspectOf(width: number, height: number) {
  const r = width / height;
  return r > 1.3 ? "16:9" : r < 0.77 ? "9:16" : "1:1";
}

async function geminiImage(prompt: string, references: Buffer[], aspectRatio: string): Promise<GeneratedImage> {
  const keys = await activeKeySet();
  const key = keys.gemini;
  if (!key) throw new UnavailableError("Gemini images are off (no Gemini key in this account)");
  if (!(await geminiImagesOn())) throw new UnavailableError("Gemini images are off (turn on the image backup in Settings)");

  const parts = [
    { text: prompt },
    ...references.map((ref) => ({ inlineData: { mimeType: "image/jpeg", data: ref.toString("base64") } })),
  ];
  let last = "Gemini image failed";
  for (const model of GEMINI_IMAGE_MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio } },
      }),
      signal: AbortSignal.timeout(90_000),
    });
    const json = await res.json().catch(() => null);
    const image: { data?: string; mimeType?: string } | undefined = json?.candidates?.[0]?.content?.parts?.find(
      (p: { inlineData?: unknown }) => p.inlineData,
    )?.inlineData;
    if (res.ok && image?.data) {
      await recordUsage(keys.id, "gemini-image", 1);
      const raw = Buffer.from(image.data, "base64");
      // Gemini sends a large PNG; the app stores JPEGs about the size Cloudflare makes.
      const jpeg = await resizeToJpeg(raw, 1024).catch(() => null);
      return jpeg
        ? { data: jpeg, mimeType: "image/jpeg", provider: `gemini/${model}` }
        : { data: raw, mimeType: image.mimeType ?? "image/png", provider: `gemini/${model}` };
    }
    if (res.status === 429) {
      await recordLimit(keys.id, "gemini-image", false);
      const full = String(json?.error?.message ?? "");
      console.warn(`[image] ${model} refused (429): ${full.slice(0, 600)}`);
      // First sentence only, without links ("...please check your plan and billing details").
      const said = full.split(/\n|\. For more information/)[0].replace(/https?:\S+/g, "").trim().slice(0, 160);
      // "limit: 0" means this key's free tier has no image output at all (billing is needed).
      const noFreeTier = /limit: 0\b/.test(full);
      throw new UnavailableError(
        noFreeTier ? "Gemini refused: this Gemini key has no free image quota (Google needs billing on it for images)" : `Gemini image limit reached${said ? ` (${said})` : ""}`,
        true,
      );
    }
    last = `Gemini ${model}: ${json?.error?.message ?? res.status}`;
  }
  throw new Error(last);
}

const geminiLooks: ImageProvider = {
  name: "gemini-images",
  generate: (prompt) => geminiImage(prompt, [], "1:1"),
};

const geminiKeyframes: ReferenceImageProvider = {
  name: "gemini-images",
  generate: (prompt, { references, width, height }) => geminiImage(prompt, references, aspectOf(width, height)),
};

// ---------- Chain ----------

function limitMessage() {
  const hours = Math.ceil(hoursUntilReset());
  return `Today's free image limit is used up. It resets in about ${hours} hour${hours === 1 ? "" : "s"} (00:00 UTC, 5 AM in Pakistan).`;
}

async function firstThatWorks<T>(attempts: { name: string; run: () => Promise<T> }[]): Promise<T> {
  const failures: string[] = [];
  const real: string[] = []; // failures other than "out of quota" or "switched off"
  let quotaOnly = true;
  for (const attempt of attempts) {
    try {
      return await attempt.run();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const skipped = error instanceof UnavailableError && (error.quota || /is not set up|are off/.test(message));
      if (!skipped) {
        quotaOnly = false;
        real.push(message);
      }
      failures.push(`${attempt.name}: ${message}`);
      console.warn(`[image] ${attempt.name} failed:`, message);
    }
  }
  // Every provider is out of quota or switched off: say so plainly, with what Gemini said if it was tried.
  if (quotaOnly) {
    const gemini = failures.find((f) => f.startsWith("gemini-images:") && !/are off/.test(f));
    throw new Error(gemini ? `${limitMessage()} ${gemini.replace(/^gemini-images:\s*/, "")}.` : limitMessage());
  }
  // Show the provider that really broke, not a backup that is simply switched off.
  throw new Error(friendlyFailure(real[0] ?? failures.at(-1) ?? ""));
}

function friendlyFailure(message: string) {
  if (/flagged|nsfw|safety|content polic/i.test(message)) return "The image model refused this prompt (safety filter). Edit the scene description and try again.";
  if (/timeout|timed out|aborted/i.test(message)) return "The image service took too long. Try again.";
  return `Image generation failed: ${message.slice(0, 200)}`;
}

export const imageAI: ImageProvider = {
  name: "chain",
  generate: (prompt) =>
    firstThatWorks([
      { name: cloudflareLooks.name, run: () => cloudflareLooks.generate(prompt) },
      { name: geminiLooks.name, run: () => geminiLooks.generate(prompt) },
    ]),
};

export const keyframeAI: ReferenceImageProvider = {
  name: "chain",
  generate: (prompt, options) =>
    firstThatWorks([
      { name: cloudflareKeyframes.name, run: () => cloudflareKeyframes.generate(prompt, options) },
      { name: geminiKeyframes.name, run: () => geminiKeyframes.generate(prompt, options) },
    ]),
};
