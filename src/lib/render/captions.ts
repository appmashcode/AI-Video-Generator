import "server-only";
import type { TimedText } from "../ai/transcribe";

/** Short caption cards (a few words each), the way short videos show them. */
const MAX_WORDS = 4;
const MAX_CHARS = 24;

/** Splits timed lines into cards and spreads each line's time over its words by length. */
export function toCards(lines: TimedText[]) {
  const cards: { start: number; end: number; words: { text: string; start: number; end: number }[] }[] = [];
  for (const line of lines) {
    const words = line.text.split(/\s+/).filter(Boolean);
    if (!words.length || line.end <= line.start) continue;
    const totalChars = words.reduce((n, w) => n + w.length + 1, 0);
    const perChar = (line.end - line.start) / totalChars;

    let t = line.start;
    let current: (typeof cards)[number] | null = null;
    for (const word of words) {
      const end = t + (word.length + 1) * perChar;
      const chars = current ? current.words.reduce((n, w) => n + w.text.length + 1, 0) : 0;
      if (!current || current.words.length >= MAX_WORDS || chars + word.length > MAX_CHARS) {
        current = { start: t, end, words: [] };
        cards.push(current);
      }
      current.words.push({ text: word, start: t, end });
      current.end = end;
      t = end;
    }
  }
  return cards;
}

function assTime(seconds: number) {
  const cs = Math.max(0, Math.round(seconds * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}

const escapeAss = (text: string) => text.replace(/\\/g, "＼").replace(/[{}]/g, "").replace(/\n/g, " ");

/**
 * ASS subtitles burned in by FFmpeg: bold white words with a black outline, and each word
 * turns yellow while it is spoken (karaoke timing).
 */
export function toAss(lines: TimedText[], width: number, height: number) {
  const fontSize = Math.round(Math.min(width, height) * 0.075);
  const marginV = Math.round(height * 0.2);
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Arial,${fontSize},&H0000E1FF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,${Math.round(fontSize / 12)},2,2,60,60,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  const events = toCards(lines).map((card) => {
    const text = card.words.map((w) => `{\\k${Math.max(1, Math.round((w.end - w.start) * 100))}}${escapeAss(w.text)}`).join(" ");
    return `Dialogue: 0,${assTime(card.start)},${assTime(card.end + 0.05)},Caption,,0,0,0,,${text}`;
  });
  return header + events.join("\n") + "\n";
}
