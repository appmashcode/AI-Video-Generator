import Link from "next/link";
import { Smartphone, Monitor, Square } from "lucide-react";
import { Badge } from "@/components/ui";
import { GENRES, LANGUAGES, labelOf } from "@/lib/constants";
import type { ProjectSummary } from "@/lib/data/projects";

const formatIcon = { "9:16": Smartphone, "16:9": Monitor, "1:1": Square } as const;

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const Icon = formatIcon[project.aspectRatio] ?? Smartphone;
  return (
    <Link
      href={`/projects/${project.id}`}
      className="group block rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-violet-500/40 hover:bg-violet-500/[0.04]"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <h3 className="font-medium text-white group-hover:text-violet-200">{project.title}</h3>
        <Icon className="size-4 shrink-0 text-zinc-500" />
      </div>
      {project.idea && <p className="mb-4 line-clamp-2 text-sm text-zinc-400">{project.idea}</p>}
      <div className="flex flex-wrap gap-2">
        <Badge tone="violet">{labelOf(GENRES, project.genre)}</Badge>
        <Badge>{labelOf(LANGUAGES, project.language)}</Badge>
        <Badge tone={project.status === "done" ? "green" : "amber"}>{project.status}</Badge>
      </div>
    </Link>
  );
}
