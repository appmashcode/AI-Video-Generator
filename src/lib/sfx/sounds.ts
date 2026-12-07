// The sound effects a scene can use. Shared by the browser (scene editor) and the server (script writer, render).
// No server-only imports here.

/** "ambient" plays under the whole scene (rain, wind); "spot" plays once at a moment (thunder, a knock). */
export type SoundKind = "ambient" | "spot";

export type SoundDef = { id: string; label: string; kind: SoundKind; hint: string };

export const SOUNDS = [
  // Ambient: loops for the whole scene.
  { id: "rain", label: "Rain", kind: "ambient", hint: "steady rain, drizzle, wet street" },
  { id: "heavy-rain", label: "Heavy rain / storm", kind: "ambient", hint: "downpour, monsoon, storm" },
  { id: "wind", label: "Wind", kind: "ambient", hint: "windy, rooftop, desert, cold night" },
  { id: "birds", label: "Birds (daytime)", kind: "ambient", hint: "morning, park, village, garden" },
  { id: "night", label: "Night crickets", kind: "ambient", hint: "quiet night outdoors" },
  { id: "traffic", label: "City traffic", kind: "ambient", hint: "road, bazaar, city street" },
  { id: "crowd", label: "Crowd chatter", kind: "ambient", hint: "market, wedding, party, classroom, office full of people" },
  { id: "room", label: "Room / fan hum", kind: "ambient", hint: "quiet room, office, ceiling fan" },
  { id: "waves", label: "Sea waves", kind: "ambient", hint: "beach, sea, boat" },
  { id: "fire", label: "Fire crackling", kind: "ambient", hint: "campfire, chulha, burning" },
  { id: "sizzle", label: "Frying / sizzling", kind: "ambient", hint: "cooking, kitchen, pakoras in oil" },
  { id: "clock", label: "Clock ticking", kind: "ambient", hint: "waiting, exam, deadline, silence" },
  { id: "heartbeat", label: "Heartbeat", kind: "ambient", hint: "fear, tension, suspense" },
  // Spot: plays once, at a moment in the scene.
  { id: "thunder", label: "Thunder", kind: "spot", hint: "lightning strike, storm, dramatic shock" },
  { id: "knock", label: "Door knock", kind: "spot", hint: "someone at the door" },
  { id: "door-slam", label: "Door slam", kind: "spot", hint: "angry exit, door bangs shut" },
  { id: "doorbell", label: "Doorbell", kind: "spot", hint: "guest arrives" },
  { id: "footsteps", label: "Footsteps", kind: "spot", hint: "walking in, sneaking, running" },
  { id: "phone-ring", label: "Phone ringing", kind: "spot", hint: "a call comes in" },
  { id: "whoosh", label: "Whoosh", kind: "spot", hint: "fast move, swipe, scene jump" },
  { id: "boing", label: "Boing (cartoon)", kind: "spot", hint: "bounce, silly fall, surprise" },
  { id: "pop", label: "Pop", kind: "spot", hint: "something appears, idea, bubble" },
  { id: "ding", label: "Ding (idea)", kind: "spot", hint: "idea, correct answer, realisation" },
  { id: "cash", label: "Cash register", kind: "spot", hint: "money, profit, deal done" },
  { id: "magic", label: "Magic sparkle", kind: "spot", hint: "magic, transformation, shine" },
  { id: "crash", label: "Crash", kind: "spot", hint: "things fall, pots and pans, accident" },
  { id: "glass-break", label: "Glass breaking", kind: "spot", hint: "window or glass smashes" },
  { id: "splash", label: "Splash", kind: "spot", hint: "falls in water, puddle, water thrown" },
  { id: "car-horn", label: "Car horn", kind: "spot", hint: "traffic, rickshaw, car honks" },
  { id: "punch", label: "Punch / thud", kind: "spot", hint: "hit, fall on the floor, slap" },
  { id: "slip", label: "Slide whistle (slip)", kind: "spot", hint: "slips, falls, cartoon drop" },
  { id: "applause", label: "Applause", kind: "spot", hint: "cheering, win, crowd claps" },
  { id: "sad-trombone", label: "Sad trombone (fail)", kind: "spot", hint: "plan fails, embarrassment" },
  { id: "dun-dun", label: "Dramatic sting", kind: "spot", hint: "shocking reveal, dramatic moment" },
] as const satisfies readonly SoundDef[];

export type SoundId = (typeof SOUNDS)[number]["id"];

/** One sound in a scene. `at` is when a spot sound plays, in seconds from the scene's start (ambient sounds ignore it). */
export type SceneSound = { sound: SoundId; at: number };

const BY_ID = new Map<string, SoundDef>(SOUNDS.map((s) => [s.id, s]));

export const soundOf = (id: string) => BY_ID.get(id) ?? null;
export const isSoundId = (id: string): id is SoundId => BY_ID.has(id);

/** Most sounds a scene can have (more becomes noise). */
export const MAX_SCENE_SOUNDS = 3;

/** Keeps known sounds only, one of each, spot times inside the scene, at most MAX_SCENE_SOUNDS. */
export function cleanSounds(list: { sound?: unknown; at?: unknown }[] | null | undefined, durationSec: number): SceneSound[] {
  const seen = new Set<string>();
  const out: SceneSound[] = [];
  for (const item of list ?? []) {
    const id = String(item?.sound ?? "").trim().toLowerCase();
    if (!isSoundId(id) || seen.has(id)) continue;
    seen.add(id);
    const at = Number(item?.at);
    const latest = Math.max(0, durationSec - 0.5);
    out.push({ sound: id, at: soundOf(id)!.kind === "spot" && Number.isFinite(at) ? Math.round(Math.min(Math.max(0, at), latest) * 10) / 10 : 0 });
    if (out.length >= MAX_SCENE_SOUNDS) break;
  }
  return out;
}

/** The sound list as the script writer reads it. */
export function soundMenu() {
  const line = (kind: SoundKind) =>
    SOUNDS.filter((s) => s.kind === kind)
      .map((s) => `${s.id} (${s.hint})`)
      .join("; ");
  return `Ambient sounds (play under the whole scene): ${line("ambient")}.\nSpot sounds (play once, at "at" seconds into the scene): ${line("spot")}.`;
}
