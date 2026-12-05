import "server-only";
import { LANGUAGES, VOICES, labelOf, type Language } from "../constants";
import { activeKeySet } from "../keysets";
import { recordLimit, recordUsage } from "../usage";

/**
 * Text to speech. Gemini TTS is the main voice (expressive, many voices, free tier).
 * When Gemini is rate limited or down, Microsoft Edge voices are used instead.
 */
export type SpeechResult = { audio: Buffer; format: "wav" | "mp3"; provider: string };

const GEMINI_TTS_MODELS = ["gemini-2.5-flash-preview-tts", "gemini-3.1-flash-tts-preview"];

// Edge voices that read each language well. Roman Urdu is read best by Hindi voices.
const EDGE_VOICES: Record<Language, { male: string; female: string }> = {
  "roman-urdu": { male: "hi-IN-MadhurNeural", female: "hi-IN-SwaraNeural" },
  hindi: { male: "hi-IN-MadhurNeural", female: "hi-IN-SwaraNeural" },
  urdu: { male: "ur-PK-AsadNeural", female: "ur-PK-UzmaNeural" },
  english: { male: "en-US-GuyNeural", female: "en-US-JennyNeural" },
};

/**
 * Edge has only one male and one female voice per language, so every Gemini voice gets its own pitch
 * and speed there: two characters never sound the same, even on the backup.
 */
const EDGE_STYLE: Record<string, { pitch: string; rate: string }> = {
  Fenrir: { pitch: "+0Hz", rate: "+6%" },
  Orus: { pitch: "-14Hz", rate: "-4%" },
  Charon: { pitch: "-8Hz", rate: "-8%" },
  Puck: { pitch: "+22Hz", rate: "+10%" },
  Algenib: { pitch: "-24Hz", rate: "-6%" },
  Kore: { pitch: "+0Hz", rate: "+0%" },
  Leda: { pitch: "+20Hz", rate: "+8%" },
  Aoede: { pitch: "-8Hz", rate: "-4%" },
  Zephyr: { pitch: "+10Hz", rate: "+6%" },
};

/** Wraps raw 16-bit mono PCM (what Gemini returns) in a WAV header. */
function pcmToWav(pcm: Buffer, sampleRate: number) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export class RateLimitError extends Error {}

async function geminiSpeech(text: string, voice: string, language: Language): Promise<SpeechResult> {
  const keys = await activeKeySet();
  const key = keys.gemini;
  if (!key) throw new Error("No Gemini key in the active key set");
  const instruction =
    language === "roman-urdu"
      ? "Read this Roman Urdu line naturally, like a Pakistani speaker in a short video, with matching emotion"
      : `Read this ${labelOf(LANGUAGES, language)} line naturally, like a character in a short video, with matching emotion`;

  let last: Error = new Error("Gemini TTS failed");
  for (const model of GEMINI_TTS_MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${instruction}: ${text}` }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
        },
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const json = await res.json().catch(() => null);
    const data: { data?: string; mimeType?: string } | undefined = json?.candidates?.[0]?.content?.parts?.find(
      (p: { inlineData?: unknown }) => p.inlineData,
    )?.inlineData;
    if (res.ok && data?.data) {
      await recordUsage(keys.id, "gemini-tts", 1);
      const rate = Number(/rate=(\d+)/.exec(data.mimeType ?? "")?.[1] ?? 24000);
      return { audio: pcmToWav(Buffer.from(data.data, "base64"), rate), format: "wav", provider: `gemini/${model}` };
    }
    if (res.status === 429) await recordLimit(keys.id, "gemini-tts", false);
    last = res.status === 429 ? new RateLimitError("Gemini TTS rate limit") : new Error(`Gemini TTS ${res.status}: ${json?.error?.message ?? ""}`);
  }
  throw last;
}

async function edgeSpeech(text: string, voice: string, language: Language): Promise<SpeechResult> {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
  const gender = VOICES.find((v) => v.value === voice)?.gender ?? "male";
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(EDGE_VOICES[language][gender], OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, EDGE_STYLE[voice] ?? {});
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) chunks.push(chunk as Buffer);
    const audio = Buffer.concat(chunks);
    if (!audio.length) throw new Error("Edge TTS returned no audio");
    return { audio, format: "mp3", provider: `edge/${EDGE_VOICES[language][gender]}/${voice}` };
  } finally {
    tts.close();
  }
}

/**
 * Speaks one line. `preferBackup` skips Gemini (used after Gemini hit its rate limit in the same batch).
 * Returns which provider was used, so a batch can switch to the backup for the rest.
 */
export async function speak(
  text: string,
  voice: string,
  language: Language,
  { preferBackup = false }: { preferBackup?: boolean } = {},
): Promise<SpeechResult & { rateLimited: boolean }> {
  if (!preferBackup) {
    try {
      return { ...(await geminiSpeech(text, voice, language)), rateLimited: false };
    } catch (error) {
      const rateLimited = error instanceof RateLimitError;
      console.warn("[tts] Gemini failed, using Edge:", error instanceof Error ? error.message : error);
      return { ...(await edgeSpeech(text, voice, language)), rateLimited };
    }
  }
  return { ...(await edgeSpeech(text, voice, language)), rateLimited: true };
}
