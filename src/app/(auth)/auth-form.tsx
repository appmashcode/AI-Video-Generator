"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, UserRound, type LucideIcon } from "lucide-react";
import { buttonClass, cn, FieldError, inputClass, Label } from "@/components/ui";
import { login, signup } from "./actions";

/** An input with an icon on the left (and room on the right for a button when `padRight`). */
function IconInput({ icon: Icon, padRight, ...props }: React.ComponentProps<"input"> & { icon: LucideIcon; padRight?: boolean }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
      <input {...props} className={cn(inputClass, "pl-10", padRight && "pr-11")} />
    </div>
  );
}

export function AuthForm({
  mode,
  defaults,
  signupOpen = false,
}: {
  mode: "login" | "signup";
  /** Filled in for a single-account studio (from .env.local). */
  defaults?: { email?: string; password?: string };
  signupOpen?: boolean;
}) {
  const [state, action, pending] = useActionState(mode === "login" ? login : signup, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const next = useSearchParams().get("next") ?? "";

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />

      {mode === "signup" && (
        <div>
          <Label htmlFor="name">Name</Label>
          <IconInput icon={UserRound} id="name" name="name" autoComplete="name" defaultValue={state?.values?.name} placeholder="Your name" required />
          <FieldError messages={state?.errors?.name} />
        </div>
      )}

      <div>
        <Label htmlFor="email">Email</Label>
        <IconInput icon={Mail} id="email" name="email" type="email" autoComplete="email" defaultValue={state?.values?.email || defaults?.email || undefined} placeholder="you@example.com" required />
        <FieldError messages={state?.errors?.email} />
      </div>

      <div>
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <IconInput
            icon={Lock}
            padRight
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            defaultValue={defaults?.password || undefined}
            placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-200"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <FieldError messages={state?.errors?.password} />
      </div>

      {state?.message && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {state.message}
        </p>
      )}

      <button type="submit" disabled={pending} className={cn(buttonClass.primary, "group w-full")}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        {pending ? (mode === "login" ? "Logging in..." : "Creating account...") : mode === "login" ? "Log in" : "Create account"}
        {!pending && <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />}
      </button>

      {/* Sign-up is closed for now (ALLOW_SIGNUP in .env.local), so the login form has no link to it. */}
      {(mode === "signup" || signupOpen) && (
        <>
          <div className="flex items-center gap-3 pt-2 text-xs text-zinc-600">
            <span className="h-px flex-1 bg-white/10" />
            {mode === "login" ? "New here?" : "Have an account?"}
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <Link href={mode === "login" ? "/signup" : "/login"} className={cn(buttonClass.secondary, "w-full")}>
            {mode === "login" ? "Create a free account" : "Log in instead"}
          </Link>
        </>
      )}
    </form>
  );
}
