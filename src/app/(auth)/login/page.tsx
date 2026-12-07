import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { env } from "@/lib/env";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  // A single-account studio on your own PC can have its login filled in (LOGIN_EMAIL / LOGIN_PASSWORD in .env.local).
  const { LOGIN_EMAIL, LOGIN_PASSWORD, ALLOW_SIGNUP } = env();
  return (
    <>
      <h1 className="text-2xl font-semibold text-white">Welcome back</h1>
      <p className="mb-7 mt-1.5 text-sm text-zinc-400">Log in to keep making your videos.</p>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <AuthForm mode="login" defaults={{ email: LOGIN_EMAIL, password: LOGIN_PASSWORD }} signupOpen={ALLOW_SIGNUP === "on"} />
      </Suspense>
    </>
  );
}
