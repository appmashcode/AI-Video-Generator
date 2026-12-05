import Link from "next/link";
import { Clapperboard, Clock, Film, Mic, Monitor, PlayCircle, Smartphone, Square, Users } from "lucide-react";
import { Badge, cn } from "@/components/ui";
import { TimeAgo } from "@/components/time-ago";
import { GENRES, LANGUAGES, labelOf } from "@/lib/constants";
import type { ProjectSummary } from "@/lib/data/projects";

const formatIcon = { "9:16": Smartphone, "16:9": Monitor, "1:1": Square } as const;

const duration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Where the project is, worked out from what it has (the stored status is only rough). */
export function stageOf(p: ProjectSummary): { label: string; tone: "default" | "violet" | "green" | "amber" } {
  if (p.videoReady) return { label: "Video ready", tone: "green" };
  if (!p.scenes) return { label: "Draft", tone: "default" };
  if (p.clips === p.scenes) return { label: "Ready to render", tone: "violet" };
  if (p.clips) return { label: "Animating", tone: "amber" };
  if (p.keyframes === p.scenes) return { label: "Images ready", tone: "violet" };
  if (p.keyframes) return { label: "Making images", tone: "amber" };
  return { label: "Script ready", tone: "violet" };
}

/** The steps from idea to video, as a thin bar of four parts. */
function Progress({ p }: { p: ProjectSummary }) {
  const steps = [
    { label: "Script", done: p.scenes ? 1 : 0 },
    { label: "Images", done: p.scenes ? p.keyframes / p.scenes : 0 },
    { label: "Clips", done: p.scenes ? p.clips / p.scenes : 0 },
    { label: "Video", done: p.videoReady ? 1 : 0 },
  ];
  return (
    <div className="grid grid-cols-4 gap-1.5" aria-label={steps.map((s) => `${s.label} ${Math.round(s.done * 100)}%`).join(", ")}>
      {steps.map((s) => (
        <div key={s.label} className="space-y-1">
          <div className="h-1 overflow-hidden rounded-full bg-white/10">
            <div className={cn("h-full rounded-full", s.done >= 1 ? "bg-emerald-400" : "bg-violet-400")} style={{ width: `${Math.round(s.done * 100)}%` }} />
          </div>
          <p className={cn("text-[10px]", s.done >= 1 ? "text-zinc-300" : "text-zinc-500")}>{s.label}</p>
        </div>
      ))}
    </div>
  );
}

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const Icon = formatIcon[project.aspectRatio] ?? Smartphone;
  const stage = stageOf(project);
  const cast = project.cast.slice(0, 3).join(", ") + (project.cast.length > 3 ? ` +${project.cast.length - 3}` : "");

  return (
    <Link
      href={`/projects/${project.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition hover:-translate-y-0.5 hover:border-violet-500/40 hover:bg-violet-500/[0.04] hover:shadow-lg hover:shadow-violet-950/40"
    >
      {/* Thumbnail: the first scene's picture */}
      <div className="relative aspect-video overflow-hidden bg-gradient-to-br from-violet-950/60 via-zinc-900 to-fuchsia-950/40">
        {project.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- keyframe from our own API
          <img src={project.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 text-zinc-500">
            {project.source === "voice" ? <Mic className="size-7" /> : <Clapperboard className="size-7" />}
            <span className="text-xs">{project.scenes ? "No pictures yet" : "No script yet"}</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/60 backdrop-blur">
          <Badge tone={stage.tone}>{stage.label}</Badge>
        </span>
        <span className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] text-zinc-200 backdrop-blur" title={`Format ${project.aspectRatio}`}>
          <Icon className="size-3" /> {project.aspectRatio}
        </span>
        {project.scenes > 0 && (
          <span className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
            <Film className="size-3" /> {project.scenes} scenes · {duration(project.seconds)}
          </span>
        )}
        {project.videoReady && (
          <PlayCircle className="absolute bottom-2 left-2.5 size-7 text-white/90 drop-shadow transition group-hover:scale-110" aria-label="Video ready" />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="line-clamp-1 font-semibold text-white group-hover:text-violet-200">{project.title}</h3>
          {project.idea && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-zinc-400">{project.idea}</p>}
        </div>

        <div className="flex items-center justify-between gap-3 text-xs">
          <p className="flex min-w-0 items-center gap-1.5 text-zinc-400" title={project.cast.join(", ")}>
            <Users className="size-3.5 shrink-0 text-zinc-500" />
            <span className="truncate">{cast || "No cast yet"}</span>
          </p>
          <span className="flex shrink-0 items-center gap-1 text-zinc-500">
            <Clock className="size-3.5" /> <TimeAgo iso={project.updatedAt} />
          </span>
        </div>

        <Progress p={project} />

        <div className="mt-auto flex flex-wrap gap-1.5 border-t border-white/5 pt-3">
          <Badge tone="violet">{labelOf(GENRES, project.genre)}</Badge>
          <Badge>{labelOf(LANGUAGES, project.language)}</Badge>
        </div>
      </div>
    </Link>
  );
}
