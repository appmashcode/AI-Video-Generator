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
  { value: "realistic", label: "Realistic / cinematic", prompt: "photorealistic, looks like a real photograph, real fur, skin and fabric textures, natural lighting, shot on a DSLR camera with an 85mm lens, cinematic color grading" },
  { value: "anime", label: "Anime", prompt: "Japanese anime style, 2D cel-shaded anime illustration, large expressive anime eyes, clean sharp line art, vibrant anime colors" },
  { value: "cartoon", label: "2D cartoon", prompt: "bold 2D cartoon style, flat colors, thick outlines" },
  { value: "clay", label: "Claymation", prompt: "claymation stop-motion style, handmade plasticine figure with visible fingerprints and clay texture, miniature handmade look" },
] as const;

export const SCRIPT_LENGTHS = [
  { value: 15, label: "15 sec" },
  { value: 30, label: "30 sec" },
  { value: 45, label: "45 sec" },
  { value: 60, label: "60 sec" },
] as const;

/** Most characters a project can cast (saved characters and new ones together). */
export const MAX_PROJECT_CHARACTERS = 8;

/** The part each cast member plays in the story. */
export const CAST_ROLES = [
  { value: "hero", label: "Hero", hint: "drives the story and wins in the end" },
  { value: "heroine", label: "Heroine", hint: "the female lead" },
  { value: "villain", label: "Villain", hint: "causes the trouble" },
  { value: "sidekick", label: "Sidekick", hint: "the hero's friend or helper" },
  { value: "comic", label: "Comedian", hint: "the funny one" },
  { value: "side", label: "Side role", hint: "a smaller part" },
] as const;
export type CastRoleValue = (typeof CAST_ROLES)[number]["value"];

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

/** Character sheet views and expressions, with how each is drawn (used in prompts). */
export const SHEET_VIEWS = [
  { value: "front", label: "Front", prompt: "full body, front view, standing straight, facing the camera" },
  { value: "side", label: "Side", prompt: "full body, side profile view facing left" },
  { value: "back", label: "Back", prompt: "full body, view from behind, back facing the camera" },
  { value: "closeup", label: "Close-up", prompt: "head and shoulders close-up portrait, facing the camera" },
] as const;

export const EXPRESSIONS = [
  { value: "happy", label: "Happy", prompt: "laughing happily, big smile", match: /\b(laugh|smil|happy|joy|cheer|grin|khush|hans)/i },
  { value: "angry", label: "Angry", prompt: "furious angry expression, frowning", match: /\b(angry|anger|furious|rage|gussa)|\bmad\b/i },
  { value: "surprised", label: "Surprised", prompt: "shocked surprised expression, wide eyes, open mouth", match: /\b(surpris|shock|stun|amaz|astonish|hairan)/i },
  { value: "sad", label: "Sad", prompt: "sad expression, teary eyes", match: /\b(sad|cry|cries|crying|tear|upset|sorrow|udaas)/i },
  { value: "scared", label: "Scared", prompt: "terrified scared expression, trembling", match: /\b(scare|terrif|fright|fear|afraid|panic|trembl)|\bdar\b/i },
  { value: "confident", label: "Confident", prompt: "confident proud expression, slight smirk", match: /\b(confident|proud|swagger|smirk|dabang)/i },
] as const;

/** Upload limits (bytes). */
export const MAX_CLIP_BYTES = 200 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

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
