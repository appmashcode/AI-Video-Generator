"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { AlertTriangle, Download, Film, Loader2 } from "lucide-react";
import { buttonClass } from "@/components/ui";
import type { FinishView } from "@/lib/data/project-workspace";
import { startRender } from "../finish-actions";

type Status = FinishView["render"];

/** Starts a render, shows live progress, then the finished video. */
export function RenderPanel({ projectId, render, issues }: { projectId: string; render: FinishView["render"]; issues: string[] }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(startRender, undefined);
  // Live status is tied to the action result it was polled for, so "Render again" starts fresh.
  const [live, setLive] = useState<{ status: Status; forState: typeof state } | null>(null);
  const current = live && live.forState === state ? live.status : null;
  const running = current ? current.status === "running" : render.status === "running" || !!state?.ok;

  // Poll progress while a render runs; refresh the page when it ends so the video appears.
  useEffect(() => {
    if (!running) return;
    let stop = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/render`, { cache: "no-store" });
        const data: Status = await res.json();
        if (stop) return;
        setLive({ status: data, forState: state });
        if (data.status !== "running") router.refresh();
      } catch {}
    };
    tick();
    const timer = setInterval(tick, 1500);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [running, projectId, router, state]);

  const view: Status = current ?? render;
  const failed = view.status === "failed";

  return (
    <div className="space-y-5">
      {issues.length > 0 && !running && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
          <p className="mb-1 flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4" /> Before you render
          </p>
          <ul className="list-inside list-disc space-y-0.5 text-amber-200/90">
            {issues.slice(0, 8).map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {running ? (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm text-zinc-200">
            <Loader2 className="size-4 animate-spin" /> {view.step || "Starting"}...
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all" style={{ width: `${view.progress}%` }} />
          </div>
          <p className="text-xs text-zinc-500">You can keep editing other things; this page updates by itself.</p>
        </div>
      ) : (
        <form action={action} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="projectId" value={projectId} />
          <button type="submit" disabled={pending || issues.length > 0} className={buttonClass.primary}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Film className="size-4" />}
            {view.videoUrl ? "Render again" : "Render video"}
          </button>
          <span className="text-sm text-zinc-500">1080p MP4. Usually under a minute for a 30 second video.</span>
          {state?.error && <span className="w-full text-sm text-red-300">{state.error}</span>}
        </form>
      )}

      {failed && !running && view.error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">Render failed: {view.error}</p>
      )}

      {view.videoUrl && !running && (
        <div className="flex flex-wrap items-start gap-5">
          <video
            key={view.videoUrl}
            src={view.videoUrl}
            controls
            playsInline
            preload="metadata"
            className="max-h-[70vh] w-full max-w-sm rounded-xl border border-white/10 bg-black"
          />
          <div className="space-y-2">
            <p className="font-medium text-white">Your video is ready</p>
            <a href={`${view.videoUrl}?download=1`} className={buttonClass.primary}>
              <Download className="size-4" /> Download MP4
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
