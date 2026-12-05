import "server-only";
import { isValidObjectId } from "mongoose";
import { getCurrentUser } from "../auth";
import { connectDB } from "../db";
import { Project } from "../models/Project";
import type { AspectRatio, Genre, Language, ProjectStatus } from "../constants";

export type ProjectSummary = {
  id: string;
  title: string;
  idea: string;
  genre: Genre;
  language: Language;
  aspectRatio: AspectRatio;
  status: ProjectStatus;
  source: "script" | "voice";
  createdAt: string;
  updatedAt: string;
  /** For the project card: a picture, how far the video has come and who is in it. */
  thumbnailUrl: string | null;
  scenes: number;
  keyframes: number;
  clips: number;
  seconds: number;
  videoReady: boolean;
  cast: string[];
};

type RawProject = {
  _id: unknown;
  title: string;
  idea?: string | null;
  genre?: string | null;
  language?: string | null;
  aspectRatio?: string | null;
  status?: string | null;
  source?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
  roles?: { name?: string | null }[] | null;
  script?: { characters?: { name?: string | null }[] | null; scenes?: { keyframeFile?: string | null; clipFile?: string | null; durationSec?: number | null }[] | null } | null;
  render?: { file?: string | null; status?: string | null } | null;
};

function toSummary(p: RawProject): ProjectSummary {
  const id = String(p._id);
  const scenes = p.script?.scenes ?? [];
  const cover = scenes.find((s) => s.keyframeFile)?.keyframeFile;
  return {
    id: String(p._id),
    title: p.title,
    idea: p.idea ?? "",
    genre: (p.genre ?? "funny") as Genre,
    language: (p.language ?? "roman-urdu") as Language,
    aspectRatio: (p.aspectRatio ?? "9:16") as AspectRatio,
    status: (p.status ?? "draft") as ProjectStatus,
    source: p.source === "voice" ? "voice" : "script",
    createdAt: (p.createdAt ?? new Date()).toISOString(),
    updatedAt: (p.updatedAt ?? new Date()).toISOString(),
    thumbnailUrl: cover ? `/api/projects/${id}/keyframes/${cover}` : null,
    scenes: scenes.length,
    keyframes: scenes.filter((s) => s.keyframeFile).length,
    clips: scenes.filter((s) => s.clipFile).length,
    seconds: Math.round(scenes.reduce((sum, s) => sum + (s.durationSec ?? 5), 0)),
    videoReady: !!p.render?.file && p.render.status !== "running",
    // The cast with parts; older projects only have the characters the script wrote.
    cast: (p.roles?.length ? p.roles : (p.script?.characters ?? [])).map((r) => r.name ?? "").filter(Boolean),
  };
}

/** Only what a project card needs (scripts can be large). */
const SUMMARY_FIELDS = {
  title: 1,
  idea: 1,
  genre: 1,
  language: 1,
  aspectRatio: 1,
  status: 1,
  source: 1,
  createdAt: 1,
  updatedAt: 1,
  "roles.name": 1,
  "script.characters.name": 1,
  "script.scenes.keyframeFile": 1,
  "script.scenes.clipFile": 1,
  "script.scenes.durationSec": 1,
  "render.file": 1,
  "render.status": 1,
};

// Every getter resolves the user itself, so one user can never read another user's projects.

export async function listMyProjects(limit = 100): Promise<ProjectSummary[]> {
  const user = await getCurrentUser();
  await connectDB();
  const rows = await Project.find({ userId: user.id }, SUMMARY_FIELDS).sort({ updatedAt: -1 }).limit(limit).lean();
  return rows.map(toSummary);
}

export async function countMyProjects(): Promise<number> {
  const user = await getCurrentUser();
  await connectDB();
  return Project.countDocuments({ userId: user.id });
}

export async function getMyProject(id: string): Promise<ProjectSummary | null> {
  if (!isValidObjectId(id)) return null;
  const user = await getCurrentUser();
  await connectDB();
  const row = await Project.findOne({ _id: id, userId: user.id }, SUMMARY_FIELDS).lean();
  return row ? toSummary(row) : null;
}
