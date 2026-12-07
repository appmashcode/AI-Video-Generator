import "server-only";
import { access, mkdir, rename, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { env } from "../env";
import { ffmpeg } from "../media/ffmpeg";
import { soundOf, type SoundId } from "./sounds";
import { SYNTH } from "./synth";

/**
 * Sound effect files, made once and cached under storage/sfx/v2/<source>/<id>.m4a (v2: spot sounds
 * also capped in loudness, so files levelled the old way are made again).
 * With FREESOUND_API_KEY set, a real CC0 recording is downloaded from Freesound; without it (or if
 * that fails) the sound is made with FFmpeg from SYNTH. Every file is levelled the same way, so the
 * render can mix them at fixed volumes.
 */
const ROOT = path.join(process.cwd(), "storage", "sfx", "v2");

/** What to search Freesound for, per sound. */
const FREESOUND_QUERY: Record<SoundId, string> = {
  rain: "rain ambience",
  "heavy-rain": "heavy rain storm",
  wind: "wind howling ambience",
  birds: "birds chirping morning",
  night: "crickets night ambience",
  traffic: "city traffic ambience",
  crowd: "crowd chatter walla",
  room: "room tone fan hum",
  waves: "ocean waves beach",
  fire: "fire crackling",
  sizzle: "frying pan sizzle",
  clock: "clock ticking",
  heartbeat: "heartbeat",
  thunder: "thunder clap",
  knock: "door knock",
  "door-slam": "door slam",
  doorbell: "doorbell ding dong",
  footsteps: "footsteps",
  "phone-ring": "phone ringing",
  whoosh: "whoosh",
  boing: "cartoon boing",
  pop: "pop cartoon",
  ding: "ding bell notification",
  cash: "cash register cha-ching",
  magic: "magic sparkle",
  crash: "crash pots pans",
  "glass-break": "glass break",
  splash: "water splash",
  "car-horn": "car horn honk",
  punch: "punch hit",
  slip: "slide whistle down",
  applause: "applause",
  "sad-trombone": "sad trombone",
  "dun-dun": "dramatic sting",
};

const exists = (file: string) =>
  access(file)
    .then(() => true)
    .catch(() => false);

/** Loudest peak and average (RMS) level of a file in dB (0 = full scale). */
function volumeOf(file: string) {
  return new Promise<{ peak: number; mean: number }>((resolve) => {
    const proc = spawn(env().FFMPEG_PATH, ["-hide_banner", "-nostdin", "-i", file, "-af", "volumedetect", "-f", "null", "-"], { windowsHide: true });
    const timer = setTimeout(() => proc.kill(), 30_000);
    let err = "";
    proc.stderr.on("data", (c: Buffer) => (err = (err + c.toString()).slice(-3000)));
    proc.on("error", () => {
      clearTimeout(timer);
      resolve({ peak: 0, mean: 0 });
    });
    proc.on("close", () => {
      clearTimeout(timer);
      const db = (name: string) => Number(err.match(new RegExp(`${name}: (-?[0-9.]+) dB`))?.[1] ?? 0);
      resolve({ peak: db("max_volume"), mean: db("mean_volume") });
    });
  });
}

/**
 * Levels a sound and saves it as AAC: ambient sounds to an even loudness (they play under speech),
 * spot sounds to a fixed peak (short sounds fool loudness meters), but never louder on average than
 * MAX_SPOT_MEAN, so a long steady tone (slide whistle, trombone) doesn't drown out the voices.
 */
const MAX_SPOT_MEAN = -17;
const spotGain = ({ peak, mean }: { peak: number; mean: number }) => Math.min(-3 - peak, MAX_SPOT_MEAN - mean);

async function level(input: string[], out: string, id: SoundId, maxSec: number) {
  const kind = soundOf(id)!.kind;
  const raw = `${out}.raw.wav`;
  await ffmpeg([...input, "-t", String(maxSec), "-ac", "2", "-ar", "48000", raw]);
  try {
    const filters =
      kind === "ambient"
        ? "loudnorm=I=-23:TP=-3,aresample=48000"
        : `volume=${spotGain(await volumeOf(raw)).toFixed(1)}dB,afade=t=out:st=${Math.max(0, maxSec - 0.15)}:d=0.15`;
    await ffmpeg(["-i", raw, "-af", `${filters},aformat=channel_layouts=stereo`, "-c:a", "aac", "-b:a", "160k", `${out}.part.m4a`]);
    await rename(`${out}.part.m4a`, out);
  } finally {
    await rm(raw, { force: true });
  }
}

async function makeSynth(id: SoundId, out: string) {
  const recipe = SYNTH[id];
  await level(["-filter_complex", recipe.graph, "-map", "[out]"], out, id, recipe.sec);
}

/** Downloads the best-rated CC0 recording for this sound from Freesound. Throws when there is none. */
async function makeFreesound(id: SoundId, out: string, token: string) {
  const ambient = soundOf(id)!.kind === "ambient";
  const params = new URLSearchParams({
    query: FREESOUND_QUERY[id],
    filter: `license:"Creative Commons 0" duration:[${ambient ? "8 TO 90" : "0.2 TO 8"}]`,
    sort: "rating_desc",
    fields: "id,name,previews,duration",
    page_size: "5",
    token,
  });
  const res = await fetch(`https://freesound.org/apiv2/search/text/?${params}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Freesound search failed (${res.status})`);
  const data = (await res.json()) as { results?: { id: number; previews?: Record<string, string> }[] };
  const pick = data.results?.find((r) => r.previews?.["preview-hq-mp3"]);
  if (!pick) throw new Error("no CC0 recording found");
  const audio = await fetch(pick.previews!["preview-hq-mp3"], { signal: AbortSignal.timeout(30_000) });
  if (!audio.ok) throw new Error(`Freesound download failed (${audio.status})`);
  const mp3 = `${out}.dl.mp3`;
  await writeFile(mp3, Buffer.from(await audio.arrayBuffer()));
  try {
    await level(["-i", mp3], out, id, ambient ? 30 : 6);
  } finally {
    await rm(mp3, { force: true });
  }
}

const making = new Map<string, Promise<string>>();
/** Sounds Freesound could not give this run (so a render does not wait on the same failure twice). */
const freesoundFailed = new Set<SoundId>();

/** Absolute path of the sound's audio file, made (and cached) on first use. */
export function soundFile(id: SoundId): Promise<string> {
  const token = freesoundFailed.has(id) ? "" : env().FREESOUND_API_KEY;
  const source = token ? "freesound" : "synth";
  const key = `${source}/${id}`;
  const running = making.get(key);
  if (running) return running;

  const job = (async () => {
    const out = path.join(ROOT, source, `${id}.m4a`);
    if (await exists(out)) return out;
    await mkdir(path.dirname(out), { recursive: true });
    if (token) {
      try {
        await makeFreesound(id, out, token);
        return out;
      } catch (error) {
        freesoundFailed.add(id);
        console.warn(`[sfx] Freesound "${id}" failed, using the made-up sound:`, error instanceof Error ? error.message : error);
        const synth = path.join(ROOT, "synth", `${id}.m4a`);
        if (await exists(synth)) return synth;
        await mkdir(path.dirname(synth), { recursive: true });
        await makeSynth(id, synth);
        return synth;
      }
    }
    await makeSynth(id, out);
    return out;
  })().finally(() => making.delete(key));
  making.set(key, job);
  return job;
}
