import "server-only";
import { isValidObjectId } from "mongoose";
import { getCurrentUser } from "../auth";
import type { CharacterStyle, CharacterType } from "../constants";
import { connectDB } from "../db";
import { Character } from "../models/Character";

export type CharacterImage = { file: string; url: string; createdAt: string };

export type CharacterView = {
  id: string;
  name: string;
  type: CharacterType;
  style: CharacterStyle;
  description: string;
  outfit: string;
  accessories: string;
  personality: string;
  dnaPrompt: string;
  images: CharacterImage[]; // newest first
  master: CharacterImage | null;
  cover: CharacterImage | null; // master, or the newest look
  sheet: { kind: string; url: string }[];
  expressions: { kind: string; url: string }[];
  sheetOutdated: boolean; // drawn from an older main look
  voice: string | null;
  updatedAt: string;
};

export const imageUrl = (characterId: string, file: string) => `/api/characters/${characterId}/images/${file}`;

type RawCharacter = {
  _id: unknown;
  name: string;
  type?: string | null;
  style?: string | null;
  description?: string | null;
  outfit?: string | null;
  accessories?: string | null;
  personality?: string | null;
  dnaPrompt: string;
  images?: { file: string; createdAt?: Date }[] | null;
  masterFile?: string | null;
  sheet?: { kind?: string | null; file?: string | null }[] | null;
  expressions?: { kind?: string | null; file?: string | null }[] | null;
  sheetFrom?: string | null;
  voice?: string | null;
  updatedAt?: Date;
};

function toView(c: RawCharacter): CharacterView {
  const id = String(c._id);
  const images = (c.images ?? [])
    .map((img) => ({ file: img.file, url: imageUrl(id, img.file), createdAt: (img.createdAt ?? new Date()).toISOString() }))
    .reverse();
  const master = images.find((img) => img.file === c.masterFile) ?? null;
  return {
    id,
    name: c.name,
    type: (c.type ?? "animal-human") as CharacterType,
    style: (c.style ?? "3d-animated") as CharacterStyle,
    description: c.description ?? "",
    outfit: c.outfit ?? "",
    accessories: c.accessories ?? "",
    personality: c.personality ?? "",
    dnaPrompt: c.dnaPrompt,
    images,
    master,
    cover: master ?? images[0] ?? null,
    sheet: (c.sheet ?? []).filter((e) => e.kind && e.file).map((e) => ({ kind: e.kind!, url: imageUrl(id, e.file!) })),
    expressions: (c.expressions ?? []).filter((e) => e.kind && e.file).map((e) => ({ kind: e.kind!, url: imageUrl(id, e.file!) })),
    sheetOutdated: !!c.sheetFrom && c.sheetFrom !== c.masterFile && ((c.sheet ?? []).length > 0 || (c.expressions ?? []).length > 0),
    voice: c.voice ?? null,
    updatedAt: (c.updatedAt ?? new Date()).toISOString(),
  };
}

export async function listMyCharacters(): Promise<CharacterView[]> {
  const user = await getCurrentUser();
  await connectDB();
  const rows = await Character.find({ userId: user.id }).sort({ updatedAt: -1 }).lean();
  return rows.map(toView);
}

export async function getMyCharacter(id: string): Promise<CharacterView | null> {
  if (!isValidObjectId(id)) return null;
  const user = await getCurrentUser();
  await connectDB();
  const row = await Character.findOne({ _id: id, userId: user.id }).lean();
  return row ? toView(row) : null;
}
