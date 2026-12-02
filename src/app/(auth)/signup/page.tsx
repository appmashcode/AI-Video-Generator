import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign up" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-xl font-semibold text-white">Create your account</h1>
      <p className="mb-6 mt-1 text-sm text-zinc-400">Create a free account and start making videos</p>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <AuthForm mode="signup" />
      </Suspense>
    </>
  );
}
