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

/** The part each cast member plays in the story, grouped for the picker. `hint` tells the AI what it means. */
export const CAST_ROLE_GROUPS = ["Leads", "Supporting", "Family", "Around town"] as const;
export const CAST_ROLES = [
  // Leads
  { value: "hero", label: "Hero", group: "Leads", hint: "the main character who drives the story and wins in the end" },
  { value: "heroine", label: "Heroine", group: "Leads", hint: "the female lead" },
  { value: "villain", label: "Villain", group: "Leads", hint: "causes the trouble and is beaten in the end" },
  { value: "antihero", label: "Antihero", group: "Leads", hint: "a flawed lead who does the right thing for selfish reasons" },
  // Supporting
  { value: "sidekick", label: "Sidekick", group: "Supporting", hint: "the hero's loyal helper" },
  { value: "friend", label: "Best friend", group: "Supporting", hint: "the lead's best friend who supports or advises them" },
  { value: "love", label: "Love interest", group: "Supporting", hint: "the one a lead is in love with" },
  { value: "comic", label: "Comedian", group: "Supporting", hint: "the funny one who gets laughs" },
  { value: "mentor", label: "Mentor", group: "Supporting", hint: "a wise guide who teaches the hero" },
  { value: "rival", label: "Rival", group: "Supporting", hint: "competes with the hero, not truly evil" },
  { value: "henchman", label: "Henchman", group: "Supporting", hint: "the villain's dim helper who does the dirty work" },
  { value: "trickster", label: "Trickster", group: "Supporting", hint: "a clever schemer who fools everyone" },
  { value: "victim", label: "Victim", group: "Supporting", hint: "the one who gets fooled, robbed or into trouble" },
  // Family
  { value: "father", label: "Father", group: "Family", hint: "a lead's father (a man)" },
  { value: "mother", label: "Mother", group: "Family", hint: "a lead's mother (a woman)" },
  { value: "husband", label: "Husband", group: "Family", hint: "a character's husband (a man)" },
  { value: "wife", label: "Wife", group: "Family", hint: "a character's wife (a woman)" },
  { value: "child", label: "Child", group: "Family", hint: "a kid in the family" },
  { value: "sibling", label: "Brother / sister", group: "Family", hint: "a lead's brother or sister" },
  { value: "grandparent", label: "Grandparent", group: "Family", hint: "an old grandfather or grandmother" },
  { value: "in-law", label: "In-law", group: "Family", hint: "a mother-in-law, father-in-law or other in-law, often bossy" },
  // Around town
  { value: "boss", label: "Boss / rich man", group: "Around town", hint: "a powerful, rich or bossy person everyone fears or envies" },
  { value: "police", label: "Police", group: "Around town", hint: "a police officer or guard" },
  { value: "neighbour", label: "Neighbour", group: "Around town", hint: "a nosy or helpful neighbour" },
  { value: "shopkeeper", label: "Shopkeeper", group: "Around town", hint: "runs a shop or stall" },
  { value: "servant", label: "Servant", group: "Around town", hint: "a servant, driver or helper at home" },
  { value: "teacher", label: "Teacher", group: "Around town", hint: "a teacher or principal" },
  { value: "doctor", label: "Doctor", group: "Around town", hint: "a doctor or hakeem" },
  { value: "side", label: "Side role", group: "Around town", hint: "any other smaller part" },
] as const;
export type CastRoleValue = (typeof CAST_ROLES)[number]["value"];

export const VOICE_MODES = [
  { value: "clip", label: "Clip audio", help: "Keep the sound inside each uploaded clip (for clips made with talking AI models)." },
  { value: "tts", label: "AI voice", help: "AI reads every dialogue line, with a different voice for each character." },
  { value: "recording", label: "My recording", help: "Upload one voiceover for the whole video. Captions are made from it." },
] as const;

/**
 * AI voices. Character voices are a Gemini voice plus an acting direction (how to perform the line);
 * plain voices just read it. `base` is the Gemini voice, `edge` the pitch and speed on the Edge backup,
 * and `kind` decides who gets it automatically (women, men, or kids, small animals and cartoons).
 */
export const VOICES = [
  // Character voices
  { value: "hero", label: "Desi Hero · bold, full of attitude", gender: "male", kind: "male", group: "character", base: "Fenrir", style: "a bold, energetic young desi hero full of attitude and swagger, punchy and confident", edge: { pitch: "+2Hz", rate: "+8%" } },
  { value: "boss", label: "Dabang Boss · deep, slow, powerful", gender: "male", kind: "male", group: "character", base: "Algenib", style: "a rich, powerful gangster boss: very deep, slow, heavy and commanding, with dramatic pauses, as if everyone fears him", edge: { pitch: "-30Hz", rate: "-14%" } },
  { value: "villain", label: "Sneaky Villain · sly, sinister", gender: "male", kind: "male", group: "character", base: "Enceladus", style: "a sly, sneaky cartoon thief: whispery and scheming, with a sinister little chuckle", edge: { pitch: "-12Hz", rate: "-6%" } },
  { value: "comic", label: "Funny Sidekick · goofy, fast", gender: "male", kind: "male", group: "character", base: "Sadachbia", style: "a goofy comedian sidekick: fast, silly and over the top, as if he is about to crack up laughing", edge: { pitch: "+16Hz", rate: "+16%" } },
  { value: "uncle", label: "Grumpy Chacha · old, complaining", gender: "male", kind: "male", group: "character", base: "Schedar", style: "a grumpy old uncle: shaky, slow and complaining, a little out of breath", edge: { pitch: "-18Hz", rate: "-16%" } },
  { value: "anchor", label: "Drama Announcer · loud, dramatic", gender: "male", kind: "male", group: "character", base: "Rasalgethi", style: "a dramatic TV announcer reading breaking news: loud, excited and theatrical", edge: { pitch: "-4Hz", rate: "+4%" } },
  { value: "heroine", label: "Sweet Heroine · soft, lovely", gender: "female", kind: "female", group: "character", base: "Achernar", style: "a sweet, kind heroine: soft, warm and gentle, with a smile in her voice", edge: { pitch: "+8Hz", rate: "+0%" } },
  { value: "taunting-wife", label: "Taunting Wife · sharp, sarcastic", gender: "female", kind: "female", group: "character", base: "Kore", style: "a bossy, sarcastic desi wife taunting her husband: sharp, dramatic and full of nakhray", edge: { pitch: "+4Hz", rate: "+10%" } },
  { value: "aunty", label: "Gossip Aunty · loud, nosy", gender: "female", kind: "female", group: "character", base: "Pulcherrima", style: "a loud, nosy gossip aunty: exaggerated, theatrical and shocked by everything", edge: { pitch: "-4Hz", rate: "+6%" } },
  { value: "dadi", label: "Dadi Amma · old, loving", gender: "female", kind: "female", group: "character", base: "Gacrux", style: "a loving old grandmother: slow, a little shaky and very warm", edge: { pitch: "-12Hz", rate: "-16%" } },
  { value: "kid", label: "Naughty Kid · squeaky, cheeky", gender: "male", kind: "light", group: "character", base: "Puck", style: "a cheeky, naughty little kid with a squeaky high voice, bouncy and playful", edge: { pitch: "+45Hz", rate: "+12%" } },
  { value: "critter", label: "Cartoon Critter · tiny, super fast", gender: "female", kind: "light", group: "character", base: "Laomedeia", style: "a tiny cartoon animal: very high, squeaky, super fast and excited", edge: { pitch: "+70Hz", rate: "+22%" } },
  { value: "little-girl", label: "Little Girl · cute, giggly", gender: "female", kind: "light", group: "character", base: "Leda", style: "a cute little girl, giggly, curious and excited", edge: { pitch: "+40Hz", rate: "+10%" } },
  // Plain voices
  { value: "Fenrir", label: "Fenrir · male, energetic", gender: "male", kind: "male", group: "plain", base: "Fenrir", style: "", edge: { pitch: "+0Hz", rate: "+6%" } },
  { value: "Orus", label: "Orus · male, firm", gender: "male", kind: "male", group: "plain", base: "Orus", style: "", edge: { pitch: "-14Hz", rate: "-4%" } },
  { value: "Charon", label: "Charon · male, calm narrator", gender: "male", kind: "male", group: "plain", base: "Charon", style: "", edge: { pitch: "-8Hz", rate: "-8%" } },
  { value: "Puck", label: "Puck · male, upbeat", gender: "male", kind: "light", group: "plain", base: "Puck", style: "", edge: { pitch: "+22Hz", rate: "+10%" } },
  { value: "Algenib", label: "Algenib · male, gravelly", gender: "male", kind: "male", group: "plain", base: "Algenib", style: "", edge: { pitch: "-24Hz", rate: "-6%" } },
  { value: "Kore", label: "Kore · female, firm", gender: "female", kind: "female", group: "plain", base: "Kore", style: "", edge: { pitch: "+0Hz", rate: "+0%" } },
  { value: "Leda", label: "Leda · female, youthful", gender: "female", kind: "female", group: "plain", base: "Leda", style: "", edge: { pitch: "+20Hz", rate: "+8%" } },
  { value: "Aoede", label: "Aoede · female, breezy", gender: "female", kind: "female", group: "plain", base: "Aoede", style: "", edge: { pitch: "-8Hz", rate: "-4%" } },
  { value: "Zephyr", label: "Zephyr · female, bright", gender: "female", kind: "female", group: "plain", base: "Zephyr", style: "", edge: { pitch: "+10Hz", rate: "+6%" } },
] as const;

export const voiceOf = (value: string | null | undefined) => VOICES.find((v) => v.value === value);
/** The short name of a voice, e.g. "Dabang Boss" or "Fenrir". */
export const voiceName = (value: string | null | undefined) => voiceOf(value)?.label.split(" · ")[0] ?? value ?? "";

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
