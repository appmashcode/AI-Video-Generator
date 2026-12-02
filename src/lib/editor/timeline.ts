// Timeline maths shared by the editor preview and the FFmpeg render. Pure functions, no server imports.
import { VOICE_DELAY, type TimedLine, type Transition } from "./types";

export type VoiceModeName = "clip" | "tts" | "recording";

export type TimelineScene = {
  id: string;
  durationSec: number;
  trimStart: number;
  transition: Transition; // how this scene starts (ignored for the first scene)
  voiceDuration: number | null;
  voiceLines: TimedLine[];
  dialogue: { speaker: string; line: string }[];
};

export type Segment = { sceneId: string; index: number; start: number; duration: number };

const round = (n: number) => Math.round(n * 1000) / 1000;

/** How long a scene plays. In AI-voice mode a scene is stretched so its voice never gets cut off. */
export function sceneLength(scene: Pick<TimelineScene, "durationSec" | "voiceDuration">, mode: VoiceModeName) {
  const voice = mode === "tts" && scene.voiceDuration ? scene.voiceDuration + VOICE_DELAY + 0.3 : 0;
  return round(Math.max(scene.durationSec || 5, voice));
}

export function computeSegments(scenes: TimelineScene[], mode: VoiceModeName): Segment[] {
  let t = 0;
  return scenes.map((scene, index) => {
    const duration = sceneLength(scene, mode);
    const seg = { sceneId: scene.id, index, start: round(t), duration };
    t += duration;
    return seg;
  });
}

/** Full video length: the scenes, or longer if a recording keeps talking (the last frame is held). */
export function totalLength(segments: Segment[], recordingDuration: number | null) {
  const scenes = segments.reduce((n, s) => n + s.duration, 0);
  return round(Math.max(scenes, recordingDuration ? recordingDuration + 0.3 : 0));
}

/** Spreads lines over a time span by their length (used when there is no exact timing). */
function spreadLines(lines: string[], start: number, end: number): TimedLine[] {
  const total = lines.reduce((n, l) => n + l.length, 0) || 1;
  let t = start;
  return lines.map((text) => {
    const d = ((end - start) * text.length) / total;
    const item = { text, start: round(t), end: round(t + d) };
    t += d;
    return item;
  });
}

/**
 * Automatic captions: exact timing from the AI voice or the recording's transcript,
 * otherwise each scene's dialogue spread over the scene.
 */
export function autoCaptions(
  scenes: TimelineScene[],
  segments: Segment[],
  mode: VoiceModeName,
  transcript: TimedLine[] | null,
): TimedLine[] {
  if (mode === "recording") return transcript ?? [];
  const lines: TimedLine[] = [];
  scenes.forEach((scene, i) => {
    const seg = segments[i];
    if (!seg) return;
    if (mode === "tts" && scene.voiceLines.length) {
      lines.push(...scene.voiceLines.map((l) => ({ text: l.text, start: round(seg.start + VOICE_DELAY + l.start), end: round(seg.start + VOICE_DELAY + l.end) })));
    } else if (scene.dialogue.length) {
      lines.push(...spreadLines(scene.dialogue.map((d) => d.line), seg.start + 0.2, seg.start + seg.duration - 0.2));
    }
  });
  return lines;
}

/** Short caption cards (a few words each), the way short videos show them. */
const MAX_WORDS = 4;
const MAX_CHARS = 24;

export type CaptionCard = { start: number; end: number; words: { text: string; start: number; end: number }[] };

/** Splits timed lines into cards and spreads each line's time over its words by length. */
export function toCards(lines: TimedLine[]): CaptionCard[] {
  const cards: CaptionCard[] = [];
  for (const line of lines) {
    const words = line.text.split(/\s+/).filter(Boolean);
    if (!words.length || line.end <= line.start) continue;
    const totalChars = words.reduce((n, w) => n + w.length + 1, 0);
    const perChar = (line.end - line.start) / totalChars;

    let t = line.start;
    let current: CaptionCard | null = null;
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
