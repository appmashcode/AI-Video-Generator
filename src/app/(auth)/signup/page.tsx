import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { env } from "@/lib/env";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign up" };

export default function SignupPage() {
  // The studio has one account for now: sign-up only opens with ALLOW_SIGNUP=on in .env.local.
  if (env().ALLOW_SIGNUP !== "on") redirect("/login");
  return (
    <>
      <h1 className="text-2xl font-semibold text-white">Create your account</h1>
      <p className="mb-7 mt-1.5 text-sm text-zinc-400">Free to start. Make your first video in minutes.</p>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <AuthForm mode="signup" signupOpen />
      </Suspense>
    </>
  );
}
