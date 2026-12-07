import "server-only";
import { activeKeySet } from "../keysets";
import { recordLimit, recordUsage } from "../usage";

/**
 * Text generation (scripts, scene prompts, character DNA).
 * Every AI vendor sits behind an interface like this one, so it can be swapped by changing one file.
 */
export type TextOptions = {
  system?: string;
  json?: boolean;
  timeoutMs?: number;
  /** Images the model should look at (e.g. to find where characters are in a keyframe). */
  images?: { mimeType: string; data: Buffer }[];
};

export interface TextProvider {
  readonly name: string;
  generate(prompt: string, options?: TextOptions): Promise<string>;
}

// Tried in order: if the first model is overloaded (503) or slow, the next one is used.
export const GEMINI_TEXT_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const GEMINI_MODELS = GEMINI_TEXT_MODELS;

class GeminiProvider implements TextProvider {
  readonly name = "gemini";

  async generate(prompt: string, options: TextOptions = {}) {
    const keys = await activeKeySet();
    const key = keys.gemini;
    if (!key) throw new Error("No Gemini key in the active key set (.env.local)");

    const body = {
      contents: [{ role: "user", parts: [...(options.images ?? []).map((i) => ({ inlineData: { mimeType: i.mimeType, data: i.data.toString("base64") } })), { text: prompt }] }],
      ...(options.system ? { systemInstruction: { parts: [{ text: options.system }] } } : {}),
      ...(options.json ? { generationConfig: { responseMimeType: "application/json" } } : {}),
    };

    let lastError: unknown;
    // When every model is busy (503 "high demand"), wait a moment and go round once more.
    for (let round = 0; round < 2; round++) {
      if (round > 0) {
        if (!/: (500|503) /.test(lastError instanceof Error ? lastError.message : "")) break;
        await new Promise((r) => setTimeout(r, 4000));
      }
      for (const model of GEMINI_MODELS) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: "POST",
              headers: { "content-type": "application/json", "x-goog-api-key": key },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
            },
          );
          const data = await res.json();
          if (res.status === 429) await recordLimit(keys.id, "gemini-text", false);
          if (!res.ok) throw new Error(`${model}: ${res.status} ${data?.error?.message ?? "request failed"}`);
          const text: string =
            data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
          if (!text) throw new Error(`${model}: empty response`);
          await recordUsage(keys.id, "gemini-text", 1);
          return text.trim();
        } catch (error) {
          lastError = error;
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Gemini request failed");
  }
}

// Used when every Gemini model fails (e.g. "high demand" for minutes). It cannot look at images.
export const GROQ_TEXT_MODEL = "openai/gpt-oss-120b";

class GroqProvider implements TextProvider {
  readonly name = "groq";

  async generate(prompt: string, options: TextOptions = {}) {
    const keys = await activeKeySet();
    const key = keys.groq;
    if (!key) throw new Error("No Groq key in the active key set (.env.local)");
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: GROQ_TEXT_MODEL,
        messages: [...(options.system ? [{ role: "system", content: options.system }] : []), { role: "user", content: prompt }],
        ...(options.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 60_000),
    });
    const data = await res.json();
    if (res.status === 429) await recordLimit(keys.id, "groq-text", false);
    if (!res.ok) throw new Error(`${GROQ_TEXT_MODEL}: ${res.status} ${data?.error?.message ?? "request failed"}`);
    const text: string = data?.choices?.[0]?.message?.content ?? "";
    if (!text.trim()) throw new Error(`${GROQ_TEXT_MODEL}: empty response`);
    await recordUsage(keys.id, "groq-text", 1);
    return text.trim();
  }
}

/** Gemini first; when it fails and the request has no images, the Groq model answers instead. */
class TextWithFallback implements TextProvider {
  readonly name = "gemini";
  private readonly main = new GeminiProvider();
  private readonly backup = new GroqProvider();

  async generate(prompt: string, options: TextOptions = {}) {
    try {
      return await this.main.generate(prompt, options);
    } catch (error) {
      if (options.images?.length || !(await activeKeySet()).groq) throw error;
      console.warn("[text] Gemini failed, using Groq:", error instanceof Error ? error.message : error);
      try {
        return await this.backup.generate(prompt, options);
      } catch {
        throw error; // the Gemini error is the one worth showing
      }
    }
  }
}

export const textAI: TextProvider = new TextWithFallback();
