"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Loader2, Square } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { buttonClass, cn } from "@/components/ui";
import type { SceneView } from "@/lib/data/project-workspace";
import { cancelAnimations, makeAllAnimations, makeAnimation } from "../finish-actions";

/** Free local image-to-video (Wan 2.2): the whole keyframe moves. Slow on this PC, so it shows a progress bar. */
export function AnimateButton({ projectId, scene }: { projectId: string; scene: SceneView }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(makeAnimation, undefined);
  const { status, progress, error, available } = scene.animate;
  const busy = status === "queued" || status === "running";

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [busy, router]);

  if (!available) return null;
  const percent = Math.round(progress * 100);

  return (
    <form action={action} className="space-y-1.5">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="sceneId" value={scene.id} />
      <button
        type="submit"
        disabled={pending || busy || !scene.keyframeUrl}
        title={scene.keyframeUrl ? "Turn the keyframe into a moving clip (free, on this computer, slow)" : "Make the keyframe first."}
        className={cn(buttonClass.secondary, "w-full justify-center px-2 py-1.5 text-xs")}
      >
        {pending || busy ? <Loader2 className="size-3.5 animate-spin" /> : <Clapperboard className="size-3.5 text-violet-300" />}
        {busy ? (status === "queued" ? "Waiting..." : `Animating ${percent}%`) : "Animate scene"}
      </button>
      {busy && (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${Math.max(3, percent)}%` }} />
        </div>
      )}
      <p className="text-[11px] leading-snug text-zinc-500">
        {busy ? "Free, on this PC. This can take 10 to 30 minutes." : scene.keyframeUrl ? "Free. The whole scene moves (slow)." : "Make the keyframe first."}
      </p>
      {status === "failed" && error && !busy && <p className="text-[11px] text-red-300">{error}</p>}
      {state?.error && <p className="text-[11px] text-red-300">{state.error}</p>}
    </form>
  );
}

/** Rough time for one 5-second clip on this PC (GTX 1070), shown before starting a batch. */
const MINUTES_PER_CLIP = 50;

function duration(minutes: number) {
  const total = Math.max(1, Math.round(minutes));
  if (total < 60) return `${total} minutes`;
  const h = Math.floor(total / 60);
  const m = Math.round((total % 60) / 10) * 10;
  return m === 60 ? `${h + 1} h` : `${h} h${m ? ` ${m} min` : ""}`;
}

const KIND_LABEL = { talk: "talking clip", anim: "animated", upload: "uploaded clip" } as const;

/**
 * Animates many scenes in one go: pick the scenes, then they are made one after another on this PC
 * (it can run overnight). Shows the scene being made, its progress and how many are waiting.
 */
export function AnimateAll({ projectId, scenes }: { projectId: string; scenes: SceneView[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(makeAllAnimations, undefined);
  const [stopping, startStop] = useTransition();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const ready = scenes.filter((s) => s.keyframeUrl);
  const running = scenes.find((s) => s.animate.status === "running");
  const waiting = scenes.filter((s) => s.animate.status === "queued").length;
  const busy = !!running || waiting > 0;

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [busy, router]);

  useEffect(() => {
    if (state?.ok) dialog.current?.close();
  }, [state]);

  if (!scenes[0]?.animate.available) return null;

  const withoutClip = () => new Set(ready.filter((s) => !s.clipUrl).map((s) => s.id));
  const open = () => {
    setChosen(withoutClip()); // default: every scene with a keyframe and no clip yet
    dialog.current?.showModal();
  };
  const toggle = (id: string) =>
    setChosen((c) => {
      const next = new Set(c);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const stopRest = () =>
    startStop(async () => {
      const f = new FormData();
      f.set("projectId", projectId);
      await cancelAnimations(f);
      router.refresh();
    });
  const progress = running?.animate.progress ?? 0;
  const percent = Math.round(progress * 100);
  const replacesTalk = [...chosen].some((id) => scenes.find((s) => s.id === id)?.clipKind === "talk");

  return (
    <div className="flex flex-wrap items-center gap-3">
      {busy ? (
        <div className="min-w-64 space-y-1.5">
          <div className="flex items-center gap-2 text-sm text-zinc-200">
            <Loader2 className="size-4 animate-spin text-violet-300" />
            {running ? `Animating scene ${running.number} · ${percent}%` : "Starting..."}
            {waiting > 0 && <span className="text-zinc-500">· {waiting} waiting</span>}
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${Math.max(3, percent)}%` }} />
          </div>
          <p className="text-[11px] text-zinc-500">
            About {duration((waiting + (running ? 1 - progress : 0)) * MINUTES_PER_CLIP)} left. You can close this page; it keeps going.
          </p>
        </div>
      ) : (
        <button type="button" onClick={open} disabled={!ready.length} className={buttonClass.secondary} title={ready.length ? undefined : "Make keyframes first."}>
          <Clapperboard className="size-4 text-violet-300" /> Animate all scenes
        </button>
      )}
      {busy && (
        <form action={cancelAnimations}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="current" value="1" />
          <ConfirmButton
            heading="Stop animating?"
            message={
              running
                ? `Scene ${running.number} stops now and its progress (${percent}%) is lost${waiting ? `; the ${waiting} waiting ${waiting === 1 ? "scene is" : "scenes are"} not animated` : ""}. Clips already made are kept.`
                : "The waiting scenes are not animated. Clips already made are kept."
            }
            confirmLabel="Stop"
            className={cn(buttonClass.danger, "px-3 py-1.5 text-xs")}
          >
            <Square className="size-3.5" /> Stop
          </ConfirmButton>
        </form>
      )}
      {busy && running && waiting > 0 && (
        <button
          type="button"
          disabled={stopping}
          onClick={stopRest}
          className={cn(buttonClass.ghost, "text-xs")}
          title="Scenes still waiting are not animated; the one being made finishes."
        >
          {stopping ? <Loader2 className="size-3.5 animate-spin" /> : <Square className="size-3.5" />} Finish this one, skip the rest
        </button>
      )}

      <dialog
        ref={dialog}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close(); // click on the backdrop
        }}
        className="m-auto w-[min(94vw,34rem)] rounded-2xl border border-white/10 bg-zinc-900 p-0 text-zinc-100 shadow-2xl shadow-black/60 backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <form action={action}>
          <input type="hidden" name="projectId" value={projectId} />
          {[...chosen].map((id) => (
            <input key={id} type="hidden" name="sceneIds" value={id} />
          ))}
          <div className="space-y-1 p-6 pb-3">
            <h2 className="text-base font-semibold">Animate scenes</h2>
            <p className="text-sm text-zinc-400">
              The whole scene moves (free, on this PC). Scenes are made one after another, about {MINUTES_PER_CLIP} minutes each, so a long list can run
              overnight.
            </p>
          </div>
          <div className="flex items-center justify-between px-6 pb-2 text-xs">
            <span className="text-zinc-500">
              {chosen.size} of {ready.length} chosen
            </span>
            <span className="flex gap-3">
              <button type="button" className="text-violet-300 hover:underline" onClick={() => setChosen(new Set(ready.map((s) => s.id)))}>
                All
              </button>
              <button type="button" className="text-violet-300 hover:underline" onClick={() => setChosen(withoutClip())}>
                Without a clip
              </button>
              <button type="button" className="text-violet-300 hover:underline" onClick={() => setChosen(new Set())}>
                None
              </button>
            </span>
          </div>
          <ul className="max-h-80 space-y-1.5 overflow-y-auto px-6">
            {scenes.map((s) => {
              const disabled = !s.keyframeUrl;
              return (
                <li key={s.id}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-2 transition has-[:checked]:border-violet-500/50 has-[:checked]:bg-violet-500/10",
                      disabled && "cursor-not-allowed opacity-50",
                    )}
                  >
                    <input type="checkbox" className="size-4 accent-violet-500" checked={chosen.has(s.id)} disabled={disabled} onChange={() => toggle(s.id)} />
                    {s.keyframeUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- small thumbnail from our own API
                      <img src={s.keyframeUrl} alt="" className="h-12 w-9 shrink-0 rounded object-cover" />
                    ) : (
                      <span className="h-12 w-9 shrink-0 rounded bg-white/5" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">Scene {s.number}</span>
                      <span className="block truncate text-xs text-zinc-500">{s.visual}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-zinc-500">{disabled ? "no keyframe" : s.clipKind ? `has ${KIND_LABEL[s.clipKind]}` : ""}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {replacesTalk && (
            <p className="px-6 pt-3 text-xs text-amber-300">Animating a scene that has a talking clip replaces it (the mouth no longer moves with the voice).</p>
          )}
          {state?.error && <p className="px-6 pt-3 text-sm text-red-300">{state.error}</p>}
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/5 bg-white/[0.02] px-6 py-4">
            <span className="text-xs text-zinc-500">{chosen.size ? `About ${duration(chosen.size * MINUTES_PER_CLIP)} in total` : "Choose scenes"}</span>
            <span className="flex gap-2">
              <button type="button" onClick={() => dialog.current?.close()} className={cn(buttonClass.secondary, "px-4 py-2")}>
                Cancel
              </button>
              <button type="submit" disabled={pending || !chosen.size} className={cn(buttonClass.primary, "px-4 py-2")}>
                {pending ? <Loader2 className="size-4 animate-spin" /> : <Clapperboard className="size-4" />}
                Animate {chosen.size || ""} {chosen.size === 1 ? "scene" : "scenes"}
              </button>
            </span>
          </div>
        </form>
      </dialog>
    </div>
  );
}
