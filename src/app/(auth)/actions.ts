"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { env } from "@/lib/env";
import { User } from "@/lib/models/User";
import { createSession, deleteSession } from "@/lib/session";

export type AuthState =
  | { errors?: Partial<Record<"name" | "email" | "password", string[]>>; message?: string; values?: { name?: string; email?: string } }
  | undefined;

const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(50),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  password: z.string().min(1, "Enter your password"),
});

/** Only allow same-site relative paths, so ?next= can't send people to another website. */
function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}

export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  // Sign-up is closed unless ALLOW_SIGNUP=on (the studio has one account for now).
  if (env().ALLOW_SIGNUP !== "on") return { message: "Sign-up is closed. Log in with the studio account." };
  const raw = { name: formData.get("name"), email: formData.get("email"), password: formData.get("password") };
  const parsed = signupSchema.safeParse(raw);
  const values = { name: String(raw.name ?? ""), email: String(raw.email ?? "") };
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  await connectDB();
  const { name, email, password } = parsed.data;
  if (await User.exists({ email })) {
    return { errors: { email: ["An account with this email already exists. Log in instead."] }, values };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, passwordHash });
  await createSession(String(user._id));
  redirect(safeNext(formData.get("next")));
}

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const raw = { email: formData.get("email"), password: formData.get("password") };
  const parsed = loginSchema.safeParse(raw);
  const values = { email: String(raw.email ?? "") };
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  await connectDB();
  const user = await User.findOne({ email: parsed.data.email }).select("+passwordHash");
  const ok = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false;
  if (!user || !ok) return { message: "Incorrect email or password.", values };

  await createSession(String(user._id));
  redirect(safeNext(formData.get("next")));
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
