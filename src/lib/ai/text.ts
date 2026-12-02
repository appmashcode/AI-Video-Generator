import "server-only";
import { env } from "../env";

/**
 * Text generation (scripts, scene prompts, character DNA).
 * Every AI vendor sits behind an interface like this one, so it can be swapped by changing one file.
 */
export interface TextProvider {
  readonly name: string;
  generate(prompt: string, options?: { system?: string; json?: boolean; timeoutMs?: number }): Promise<string>;
}

// Tried in order: if the first model is overloaded (503) or slow, the next one is used.
const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];

class GeminiProvider implements TextProvider {
  readonly name = "gemini";

  async generate(prompt: string, options: { system?: string; json?: boolean; timeoutMs?: number } = {}) {
    const key = env().GEMINI_API_KEY;
    if (!key) throw new Error("GEMINI_API_KEY is not set in .env.local");

    const body = {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      ...(options.system ? { systemInstruction: { parts: [{ text: options.system }] } } : {}),
      ...(options.json ? { generationConfig: { responseMimeType: "application/json" } } : {}),
    };

    let lastError: unknown;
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
        if (!res.ok) throw new Error(`${model}: ${res.status} ${data?.error?.message ?? "request failed"}`);
        const text: string =
          data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
        if (!text) throw new Error(`${model}: empty response`);
        return text.trim();
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Gemini request failed");
  }
}

export const textAI: TextProvider = new GeminiProvider();
