"use client";

import { useOptimistic, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/components/ui";
import { toggleGeminiImages } from "./actions";

/** On/off switch for drawing images with Gemini when Cloudflare's free images are used up. */
export function ImageBackupToggle({ on, locked, canManage }: { on: boolean; locked: boolean; canManage: boolean }) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(on);
  const disabled = pending || locked || !canManage;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={shown}
      aria-label="Use Gemini for images when Cloudflare is used up"
      disabled={disabled}
      title={locked ? "Always on: GEMINI_IMAGES=on is set in .env.local" : !canManage ? "Only admins can change this" : undefined}
      onClick={() =>
        start(async () => {
          setShown(!shown);
          await toggleGeminiImages(!shown);
        })
      }
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-60",
        shown ? "border-violet-400/50 bg-gradient-to-r from-violet-600 to-fuchsia-600" : "border-white/15 bg-white/10",
      )}
    >
      <span className={cn("grid size-5 place-items-center rounded-full bg-white shadow transition", shown ? "translate-x-6" : "translate-x-1")}>
        {pending && <Loader2 className="size-3 animate-spin text-violet-600" />}
      </span>
    </button>
  );
}
