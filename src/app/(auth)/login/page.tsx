import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold text-white">Welcome back</h1>
      <p className="mb-7 mt-1.5 text-sm text-zinc-400">Log in to keep making your videos.</p>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <AuthForm mode="login" />
      </Suspense>
    </>
  );
}
