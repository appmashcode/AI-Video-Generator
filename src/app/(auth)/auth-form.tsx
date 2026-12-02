"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { buttonClass, FieldError, inputClass, Label } from "@/components/ui";
import { login, signup } from "./actions";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [state, action, pending] = useActionState(mode === "login" ? login : signup, undefined);
  const next = useSearchParams().get("next") ?? "";

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />

      {mode === "signup" && (
        <div>
          <Label htmlFor="name">Name</Label>
          <input id="name" name="name" autoComplete="name" defaultValue={state?.values?.name} className={inputClass} placeholder="Your name" required />
          <FieldError messages={state?.errors?.name} />
        </div>
      )}

      <div>
        <Label htmlFor="email">Email</Label>
        <input id="email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email} className={inputClass} placeholder="you@example.com" required />
        <FieldError messages={state?.errors?.email} />
      </div>

      <div>
        <Label htmlFor="password">Password</Label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          className={inputClass}
          placeholder={mode === "signup" ? "At least 8 characters" : "••••••••"}
          required
        />
        <FieldError messages={state?.errors?.password} />
      </div>

      {state?.message && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{state.message}</p>
      )}

      <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
        {pending && <Loader2 className="size-4 animate-spin" />}
        {mode === "login" ? "Log in" : "Create account"}
      </button>

      <p className="text-center text-sm text-zinc-400">
        {mode === "login" ? (
          <>
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="text-violet-400 hover:underline">
              Sign up
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="text-violet-400 hover:underline">
              Log in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
