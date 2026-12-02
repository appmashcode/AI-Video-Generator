import "server-only";
import { cache } from "react";
import { isValidObjectId } from "mongoose";
import { redirect } from "next/navigation";
import { connectDB } from "./db";
import { User } from "./models/User";
import { getSession } from "./session";

export type CurrentUser = { id: string; name: string; email: string; credits: number };

/**
 * Data Access Layer: reads the session and loads the user once per request.
 * Call it inside a <Suspense> boundary (it reads cookies).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const session = await getSession();
  if (!session) redirect("/login");

  // A valid cookie for a user that no longer exists: clear it, or proxy would bounce /login back here.
  if (!isValidObjectId(session.userId)) redirect("/api/auth/logout");

  await connectDB();
  const user = await User.findById(session.userId).lean();
  if (!user) redirect("/api/auth/logout");

  return { id: String(user._id), name: user.name, email: user.email, credits: user.credits ?? 0 };
});
