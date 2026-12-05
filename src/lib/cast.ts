import { z } from "zod";
import { CAST_ROLES, MAX_PROJECT_CHARACTERS, VOICES, values, type CastRoleValue } from "./constants";

/**
 * A project's cast: who plays which part in the story. Shared by the forms (client) and the actions (server).
 * The form sends the whole cast as JSON in one hidden field named "cast".
 */
export type CastRow = { name: string; role: CastRoleValue; about: string; characterId: string | null; voice: string | null }; // voice: null = pick one

const rowSchema = z.object({
  name: z.string().trim().min(1).max(40),
  role: z.enum(values(CAST_ROLES)).catch("side"),
  about: z.string().trim().max(200).catch(""),
  characterId: z
    .string()
    .regex(/^[a-f0-9]{24}$/i)
    .nullable()
    .catch(null),
  voice: z.enum(values(VOICES)).nullable().catch(null),
});

/** Reads the "cast" field: valid rows only, no repeated names, at most MAX_PROJECT_CHARACTERS. */
export function parseCast(value: unknown): CastRow[] {
  if (typeof value !== "string" || !value) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const rows: CastRow[] = [];
  for (const item of raw) {
    const r = rowSchema.safeParse(item);
    if (!r.success) continue;
    const key = r.data.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(r.data);
    if (rows.length >= MAX_PROJECT_CHARACTERS) break;
  }
  return rows;
}

/**
 * The name each attached saved character plays under in this story (character id -> cast name), so a
 * saved lion "Leo Luxe" can play "Sheru Bhai". Characters that are not attached keep their own name.
 */
export function castNames(roles: { name: string; characterId?: unknown }[] | null | undefined) {
  const names = new Map<string, string>();
  for (const r of roles ?? []) if (r.characterId && r.name) names.set(String(r.characterId), r.name);
  return names;
}

export const roleLabel =(role: string) => CAST_ROLES.find((r) => r.value === role)?.label ?? "Side role";
