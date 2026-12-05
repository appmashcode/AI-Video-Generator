import "server-only";
import { Types } from "mongoose";
import type { CastRow } from "./cast";
import { connectDB } from "./db";
import { Character } from "./models/Character";

/**
 * Turns cast rows from a form into what the project stores: links only to the user's own characters
 * (a link to anyone else's is dropped, the row stays as a new character), and the list of linked
 * characters in cast order. A saved character attached to two parts keeps only the first. A part's voice
 * may be null: then it is picked from the part each time (see characterVoices).
 */
export async function castToSave(userId: string, rows: CastRow[]) {
  const ids = rows.map((r) => r.characterId).filter((id): id is string => !!id);
  await connectDB();
  const mine = ids.length ? await Character.find({ _id: { $in: ids }, userId }, { _id: 1 }).lean() : [];
  const allowed = new Set(mine.map((c) => String(c._id)));
  const used = new Set<string>(); // one saved character plays one part
  const roles = rows.map((r) => {
    const id = r.characterId && allowed.has(r.characterId) && !used.has(r.characterId) ? r.characterId : null;
    if (id) used.add(id);
    return { name: r.name, role: r.role, about: r.about, characterId: id ? new Types.ObjectId(id) : null, voice: r.voice };
  });
  const characterIds = [...new Set(roles.filter((r) => r.characterId).map((r) => String(r.characterId)))].map((id) => new Types.ObjectId(id));
  return { roles, characterIds };
}
