import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { Language } from "../constants";
import { activeKeySet } from "../keysets";
import { recordLimit, recordUsage } from "../usage";
import { textAI } from "./text";

export type TimedText = { text: string; start: number; end: number };

const WHISPER_LANGUAGE: Partial<Record<Language, string>> = { urdu: "ur", hindi: "hi", english: "en" };

/** A line ends at sentence punctuation, at a pause, or when it gets long. */
const PAUSE = 0.45;
const MAX_LINE_SECONDS = 6;
const SENTENCE_END = /[.!?،۔।,;:…]["')\]]?$/;

type Word = { word: string; start: number; end: number };

/**
 * Builds sentence-sized lines from word timings. Whisper's own segments can cover a whole
 * recording in one piece, which is useless for cutting scenes, so we cut lines ourselves.
 * Punctuation comes from the segment text, matched to the words one by one.
 */
function linesFromWords(words: Word[], segmentText: string): TimedText[] {
  const tokens = segmentText.split(/\s+/).filter(Boolean);
  const punctuated = tokens.length === words.length; // only trust punctuation if the counts line up
  const lines: TimedText[] = [];
  let parts: string[] = [];
  let start = 0;
  let end = 0;
  const flush = () => {
    if (parts.length) lines.push({ text: parts.join(" "), start, end });
    parts = [];
  };

  words.forEach((w, i) => {
    const text = punctuated ? tokens[i] : w.word.trim();
    if (!text) return;
    if (parts.length && (w.start - end > PAUSE || w.end - start > MAX_LINE_SECONDS)) flush();
    if (!parts.length) start = w.start;
    parts.push(text);
    end = w.end;
    if (punctuated && SENTENCE_END.test(text)) flush();
  });
  flush();
  return lines;
}

const linesSchema = z.object({ lines: z.array(z.object({ n: z.coerce.number(), text: z.string() })) });

/**
 * Whisper often mixes Urdu or Hindi script and odd spellings into Roman Urdu speech.
 * The text AI rewrites each numbered line in clean Roman Urdu. Lines are matched back by number,
 * so every line keeps its own timing; any line the AI skips keeps Whisper's text.
 */
async function cleanRomanUrdu(lines: TimedText[]): Promise<TimedText[]> {
  if (!lines.length) return lines;
  const input = JSON.stringify({ lines: lines.map((l, i) => ({ n: i + 1, text: l.text })) });
  const system = `You fix transcripts of Pakistani Roman Urdu speech.
Rewrite every numbered line in natural Roman Urdu (Urdu written in English letters, the way people text), for example "dbang shir" -> "dabang sher", "ایک" -> "ek", "और फिर" -> "aur phir".
Keep the same words and meaning and keep English words as they are.
Never merge or split lines: line n in the output holds only the words of line n in the input, even if it is a single word.
Return JSON {"lines": [{"n": number, "text": string}]} with all ${lines.length} lines.`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await textAI.generate(input, { system, json: true, timeoutMs: 30_000 });
      const fixed = new Map(linesSchema.parse(JSON.parse(raw)).lines.map((l) => [l.n, l.text.trim()]));
      if (fixed.size === lines.length) return lines.map((l, i) => ({ ...l, text: fixed.get(i + 1) || l.text }));
    } catch (error) {
      console.warn("[transcribe] Roman Urdu clean-up failed:", error instanceof Error ? error.message : error);
    }
  }
  return lines; // keep Whisper's text rather than risk shifting captions
}

/**
 * Speech to text as timed, sentence-sized lines (Groq Whisper with word timestamps).
 * `hint` is example text in the expected spelling: for Roman Urdu it nudges Whisper towards Latin letters.
 */
export async function transcribe(file: string, language: Language, hint = ""): Promise<TimedText[]> {
  const keys = await activeKeySet();
  const key = keys.groq;
  if (!key) throw new Error("No Groq key in the active key set, so speech cannot be turned into text.");

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(await readFile(file))]), path.basename(file));
  form.append("model", "whisper-large-v3-turbo");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("timestamp_granularities[]", "segment");
  const lang = WHISPER_LANGUAGE[language];
  if (lang) form.append("language", lang);
  const prompt = (language === "roman-urdu" ? `Roman Urdu. ${hint}` : hint).slice(0, 800);
  if (prompt.trim()) form.append("prompt", prompt);

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(120_000),
  });
  const json = await res.json().catch(() => null);
  // Groq reports its real limits in headers; keep the latest so Settings can show what is left.
  const limits = Object.fromEntries([...res.headers].filter(([k]) => k.startsWith("x-ratelimit-")));
  if (res.status === 429) await recordLimit(keys.id, "groq", false);
  if (!res.ok) throw new Error(`Transcription failed: ${json?.error?.message ?? res.status}`);
  await recordUsage(keys.id, "groq", Number(json?.duration) || 0, Object.keys(limits).length ? limits : undefined);

  const words: Word[] = json?.words ?? [];
  const segments: TimedText[] = (json?.segments ?? []).map((s: TimedText) => ({ text: s.text.trim(), start: s.start, end: s.end }));
  let lines = words.length
    ? linesFromWords(words, segments.map((s) => s.text).join(" "))
    : segments.filter((s) => s.text);

  // Roman Urdu always gets the clean-up pass: besides other scripts, Whisper's Latin spellings are often off.
  if (language === "roman-urdu") lines = await cleanRomanUrdu(lines);
  return lines;
}
