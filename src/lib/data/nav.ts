import "server-only";
import { getCurrentUser } from "../auth";
import { connectDB } from "../db";
import { Character } from "../models/Character";
import { Project } from "../models/Project";

/** How many projects, characters and voice videos the signed-in user has, for the sidebar badges. */
export async function getNavCounts() {
  const user = await getCurrentUser();
  await connectDB();
  const [projects, voice, characters] = await Promise.all([
    Project.countDocuments({ userId: user.id }),
    Project.countDocuments({ userId: user.id, source: "voice" }),
    Character.countDocuments({ userId: user.id }),
  ]);
  return { "/projects": projects, "/characters": characters, "/voice-to-video": voice } as Record<string, number>;
}
