import "server-only";
import { geminiImagesOn } from "../image-backup";
import { FREE_NEURONS_PER_DAY, NEURONS_PER_KEYFRAME, NEURONS_PER_LOOK } from "../ai/image-usage";
import { getCurrentUser } from "../auth";
import { activeKeySet, canManageKeySets, listKeySets } from "../keysets";
import { hoursUntilReset, usageToday, type ServiceUsage } from "../usage";

export type AiAccountView = {
  id: string;
  label: string;
  active: boolean;
  keys: { gemini: string | null; groq: string | null; cloudflare: string | null }; // last 4 characters only
  images: ReturnType<typeof images>;
  groq: { secondsToday: number; requestsToday: number; hourAudioLeft: number | null; hourAudioLimit: number | null; dayRequestsLeft: number | null; dayRequestsLimit: number | null; limitedAt: string | null };
  gemini: { text: number; tts: number; image: number; limitedAt: string | null; imageRefusedAt: string | null };
};

export type AiAccounts = { canManage: boolean; resetHours: number; accounts: AiAccountView[] };

const tail = (key: string) => (key ? `…${key.slice(-4)}` : null);
const num = (v: string | undefined) => (v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null);
const latest = (...dates: (string | null)[]) => dates.filter(Boolean).sort().at(-1) ?? null;

function images(cf: ServiceUsage) {
  const used = cf.exhausted ? Math.max(cf.amount, FREE_NEURONS_PER_DAY) : cf.amount;
  const left = Math.max(0, FREE_NEURONS_PER_DAY - used);
  return {
    used,
    limit: FREE_NEURONS_PER_DAY,
    percent: Math.min(100, Math.round((used / FREE_NEURONS_PER_DAY) * 100)),
    keyframesLeft: Math.floor(left / NEURONS_PER_KEYFRAME),
    looksLeft: Math.floor(left / NEURONS_PER_LOOK),
    count: cf.requests,
    exhausted: cf.exhausted,
    // A video needs one keyframe per scene (unless you upload your own clips): ~3, 6 or 12 scenes.
    videos: { s15: Math.floor(left / NEURONS_PER_KEYFRAME / 3), s30: Math.floor(left / NEURONS_PER_KEYFRAME / 6), s60: Math.floor(left / NEURONS_PER_KEYFRAME / 12) },
  };
}

/** All key sets with today's usage. Keys themselves never leave the server. */
export async function getAiAccounts(): Promise<AiAccounts> {
  const user = await getCurrentUser();
  const active = await activeKeySet();
  const accounts = await Promise.all(
    listKeySets().map(async (set): Promise<AiAccountView> => {
      const u = await usageToday(set.id);
      const g = u.groq.limits ?? {};
      return {
        id: set.id,
        label: set.label,
        active: set.id === active.id,
        keys: { gemini: tail(set.gemini), groq: tail(set.groq), cloudflare: set.cloudflareAccount && set.cloudflareToken ? tail(set.cloudflareToken) : null },
        images: images(u.cloudflare),
        groq: {
          secondsToday: Math.round(u.groq.amount),
          requestsToday: u.groq.requests,
          hourAudioLeft: num(g["x-ratelimit-remaining-audio-seconds"]),
          hourAudioLimit: num(g["x-ratelimit-limit-audio-seconds"]),
          dayRequestsLeft: num(g["x-ratelimit-remaining-requests"]),
          dayRequestsLimit: num(g["x-ratelimit-limit-requests"]),
          limitedAt: u.groq.limitedAt,
        },
        gemini: {
          text: u["gemini-text"].requests,
          tts: u["gemini-tts"].requests,
          image: u["gemini-image"].requests,
          limitedAt: latest(u["gemini-text"].limitedAt, u["gemini-tts"].limitedAt), // scripts and voices
          imageRefusedAt: u["gemini-image"].limitedAt, // the image backup was refused (e.g. no billing)
        },
      };
    }),
  );
  return { canManage: canManageKeySets(user.email), resetHours: Math.ceil(hoursUntilReset()), accounts };
}

/** Small summary of the active account for the sidebar. */
export async function getActiveAccountSummary() {
  const active = await activeKeySet();
  const usage = await usageToday(active.id);
  const backup = !!active.gemini && (await geminiImagesOn());
  // "blocked": Google refused images for this key today, so the backup does not help.
  return { label: active.label, multiple: listKeySets().length > 1, backup, backupBlocked: backup && !!usage["gemini-image"].limitedAt, ...images(usage.cloudflare) };
}
