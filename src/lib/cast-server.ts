import "server-only";
import { Types } from "mongoose";
import type { CastRow } from "./cast";
import { connectDB } from "./db";
import { Character } from "./models/Character";

/**
 * Turns cast rows from a form into what the project stores: links only to the user's own characters
 * (a link to anyone else's is dropped, the row stays as a new character), and the list of linked
 * characters in cast order.
 */
export async function castToSave(userId: string, rows: CastRow[]) {
  const ids = rows.map((r) => r.characterId).filter((id): id is string => !!id);
  await connectDB();
  const mine = ids.length ? await Character.find({ _id: { $in: ids }, userId }, { _id: 1 }).lean() : [];
  const allowed = new Set(mine.map((c) => String(c._id)));
  const roles = rows.map((r) => ({
    name: r.name,
    role: r.role,
    about: r.about,
    characterId: r.characterId && allowed.has(r.characterId) ? new Types.ObjectId(r.characterId) : null,
  }));
  const characterIds = [...new Set(roles.filter((r) => r.characterId).map((r) => String(r.characterId)))].map((id) => new Types.ObjectId(id));
  return { roles, characterIds };
}
