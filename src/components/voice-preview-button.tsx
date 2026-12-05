"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Play, Square } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";
import { voiceName } from "@/lib/constants";

/** Plays a short sample of an AI voice (the first play may take a few seconds while it is made). */
export function VoicePreviewButton({
  voice,
  language = "roman-urdu",
  className,
  compact = false,
}: {
  voice: string;
  language?: string;
  className?: string;
  compact?: boolean; // icon only
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");

  // Stop the sample when the button goes away (the parent remounts it when the voice changes).
  useEffect(() => () => audio.current?.pause(), []);

  if (!voice) return null;

  const toggle = async () => {
    if (state === "playing") {
      audio.current?.pause();
      setState("idle");
      return;
    }
    setState("loading");
    // A fresh element each time; the sample itself is cached on the server and by the browser.
    const a = new Audio(`/api/voices/preview?voice=${encodeURIComponent(voice)}&language=${encodeURIComponent(language)}`);
    a.addEventListener("ended", () => setState("idle"));
    a.addEventListener("error", () => setState("error"));
    audio.current = a;
    try {
      await a.play();
      setState("playing");
    } catch {
      setState("error");
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={state === "error" ? "Could not play the sample. Click to try again." : `Play a sample of ${voiceName(voice)}`}
      aria-label={state === "playing" ? `Stop the sample of ${voiceName(voice)}` : `Play a sample of ${voiceName(voice)}`}
      className={cn(buttonClass.secondary, "shrink-0", compact && "px-2.5", state === "error" && "border-red-500/50", className)}
    >
      {state === "loading" ? <Loader2 className="size-4 animate-spin" /> : state === "playing" ? <Square className="size-4" /> : <Play className="size-4" />}
      {!compact && (state === "loading" ? "Loading..." : state === "playing" ? "Stop" : state === "error" ? "Try again" : "Play")}
    </button>
  );
}
