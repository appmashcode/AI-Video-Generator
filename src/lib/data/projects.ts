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
};

function toSummary(p: RawProject): ProjectSummary {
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
  };
}

// Every getter resolves the user itself, so one user can never read another user's projects.

export async function listMyProjects(limit = 100): Promise<ProjectSummary[]> {
  const user = await getCurrentUser();
  await connectDB();
  const rows = await Project.find({ userId: user.id }).sort({ updatedAt: -1 }).limit(limit).lean();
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
  const row = await Project.findOne({ _id: id, userId: user.id }).lean();
  return row ? toSummary(row) : null;
}
