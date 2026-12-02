// Shared option lists. Safe to import from client and server code.

export const GENRES = [
  { value: "funny", label: "Funny / Comedy" },
  { value: "romantic", label: "Romantic" },
  { value: "action", label: "Action / Gangster" },
  { value: "drama", label: "Drama / Emotional" },
  { value: "horror", label: "Horror / Mystery" },
  { value: "mature", label: "Mature 18+ (non-explicit)" },
  { value: "custom", label: "Custom" },
] as const;

export const LANGUAGES = [
  { value: "roman-urdu", label: "Roman Urdu" },
  { value: "urdu", label: "Urdu" },
  { value: "hindi", label: "Hindi" },
  { value: "english", label: "English" },
] as const;

export const ASPECT_RATIOS = [
  { value: "9:16", label: "9:16 · Shorts / Reels" },
  { value: "16:9", label: "16:9 · YouTube" },
  { value: "1:1", label: "1:1 · Square" },
] as const;

export const PROJECT_STATUSES = ["draft", "scripting", "producing", "rendering", "done"] as const;

export const CHARACTER_TYPES = [
  { value: "animal-human", label: "Animal head, human body" },
  { value: "animal", label: "Animal" },
  { value: "human", label: "Human" },
  { value: "creature", label: "Creature / robot / fantasy" },
] as const;

export const CHARACTER_STYLES = [
  { value: "3d-animated", label: "3D animated movie", prompt: "3D animated feature film style render, stylized, expressive" },
  { value: "realistic", label: "Realistic / cinematic", prompt: "photorealistic cinematic style, realistic textures" },
  { value: "anime", label: "Anime", prompt: "high quality anime illustration style, clean line art" },
  { value: "cartoon", label: "2D cartoon", prompt: "bold 2D cartoon style, flat colors, thick outlines" },
  { value: "clay", label: "Claymation", prompt: "claymation stop-motion style, handmade clay texture" },
] as const;

export const SCRIPT_LENGTHS = [
  { value: 15, label: "15 sec" },
  { value: 30, label: "30 sec" },
  { value: 45, label: "45 sec" },
  { value: 60, label: "60 sec" },
] as const;

/** Most characters a project can cast. */
export const MAX_PROJECT_CHARACTERS = 4;

export const VOICE_MODES = [
  { value: "clip", label: "Clip audio", help: "Keep the sound inside each uploaded clip (for clips made with talking AI models)." },
  { value: "tts", label: "AI voice", help: "AI reads every dialogue line, with a different voice for each character." },
  { value: "recording", label: "My recording", help: "Upload one voiceover for the whole video. Captions are made from it." },
] as const;

/** AI voices (Gemini voice names). `gender` picks the backup Edge voice when Gemini is unavailable. */
export const VOICES = [
  { value: "Fenrir", label: "Fenrir · male, energetic", gender: "male" },
  { value: "Orus", label: "Orus · male, firm", gender: "male" },
  { value: "Charon", label: "Charon · male, calm narrator", gender: "male" },
  { value: "Puck", label: "Puck · male, upbeat", gender: "male" },
  { value: "Algenib", label: "Algenib · male, gravelly", gender: "male" },
  { value: "Kore", label: "Kore · female, firm", gender: "female" },
  { value: "Leda", label: "Leda · female, youthful", gender: "female" },
  { value: "Aoede", label: "Aoede · female, breezy", gender: "female" },
  { value: "Zephyr", label: "Zephyr · female, bright", gender: "female" },
] as const;

/** Upload limits (bytes). */
export const MAX_CLIP_BYTES = 200 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

/** Credits charged per generated image. */
export const IMAGE_CREDIT_COST = 1;
/** Looks generated per request. */
export const LOOKS_PER_BATCH = 4;

export type Genre = (typeof GENRES)[number]["value"];
export type Language = (typeof LANGUAGES)[number]["value"];
export type AspectRatio = (typeof ASPECT_RATIOS)[number]["value"];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type CharacterType = (typeof CHARACTER_TYPES)[number]["value"];
export type CharacterStyle = (typeof CHARACTER_STYLES)[number]["value"];
export type VoiceMode = (typeof VOICE_MODES)[number]["value"];
export type VoiceId = (typeof VOICES)[number]["value"];

export const values = <T extends readonly { value: string }[]>(list: T) =>
  list.map((item) => item.value) as [T[number]["value"], ...T[number]["value"][]];

export const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((item) => item.value === value)?.label ?? value;
