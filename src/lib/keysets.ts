import "server-only";
import { cache } from "react";
import { connectDB } from "./db";
import { env } from "./env";
import { AppSetting } from "./models/AppSetting";

/**
 * AI key sets: groups of API keys that belong to one account owner, e.g. KEYSET_ABDULLAH_LABEL plus
 * GEMINI_API_KEY_ABDULLAH, GROQ_API_KEY_ABDULLAH, CLOUDFLARE_ACCOUNT_ID_ABDULLAH, CLOUDFLARE_API_TOKEN_ABDULLAH.
 * The active set is chosen on the Settings page. A key a set does not have falls back to the plain key.
 */
export type KeySet = {
  id: string; // "abdullah"
  label: string; // "Abdullah"
  gemini: string;
  groq: string;
  cloudflareAccount: string;
  cloudflareToken: string;
};

const SETTING_KEY = "activeKeyset";

export function listKeySets(): KeySet[] {
  const base = env();
  const ids = Object.keys(process.env)
    .map((k) => /^KEYSET_([A-Z0-9]+)_LABEL$/.exec(k)?.[1])
    .filter((id): id is string => !!id)
    .sort();
  const pick = (name: string, id: string, fallback: string) => process.env[`${name}_${id}`]?.trim() || fallback;

  if (!ids.length) {
    return [
      { id: "default", label: "Default", gemini: base.GEMINI_API_KEY, groq: base.GROQ_API_KEY, cloudflareAccount: base.CLOUDFLARE_ACCOUNT_ID, cloudflareToken: base.CLOUDFLARE_API_TOKEN },
    ];
  }
  return ids.map((id) => ({
    id: id.toLowerCase(),
    label: process.env[`KEYSET_${id}_LABEL`]?.trim() || id,
    gemini: pick("GEMINI_API_KEY", id, base.GEMINI_API_KEY),
    groq: pick("GROQ_API_KEY", id, base.GROQ_API_KEY),
    cloudflareAccount: pick("CLOUDFLARE_ACCOUNT_ID", id, base.CLOUDFLARE_ACCOUNT_ID),
    cloudflareToken: pick("CLOUDFLARE_API_TOKEN", id, base.CLOUDFLARE_API_TOKEN),
  }));
}

/**
 * Read from the database on every request (one small query), never from a timed in-memory cache:
 * Next.js may render pages in a different worker than the one that ran the "switch" action,
 * and a stale cache there would keep showing the old account. React's cache() only de-duplicates
 * reads within one render.
 */
export const activeKeySetId = cache(async (): Promise<string> => {
  await connectDB();
  const doc = await AppSetting.findOne({ key: SETTING_KEY }).lean();
  return doc?.value ?? "";
});

/** The key set the app uses right now (the first one if none was chosen or the chosen one was removed). */
export async function activeKeySet(): Promise<KeySet> {
  const sets = listKeySets();
  const id = await activeKeySetId();
  return sets.find((s) => s.id === id) ?? sets[0];
}

export async function setActiveKeySet(id: string): Promise<boolean> {
  if (!listKeySets().some((s) => s.id === id)) return false;
  await connectDB();
  await AppSetting.updateOne({ key: SETTING_KEY }, { $set: { value: id } }, { upsert: true });
  return true;
}

/** Who may switch key sets: ADMIN_EMAILS (comma separated), or any signed-in user when it is empty. */
export function canManageKeySets(email: string) {
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return !admins.length || admins.includes(email.toLowerCase());
}
