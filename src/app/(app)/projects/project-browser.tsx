"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, SearchX, X } from "lucide-react";
import { ProjectCard, stageOf } from "@/components/project-card";
import { buttonClass, cn, inputClass, selectStyle } from "@/components/ui";
import { GENRES, LANGUAGES, labelOf } from "@/lib/constants";
import type { ProjectSummary } from "@/lib/data/projects";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "progress", label: "In progress" },
  { value: "ready", label: "Video ready" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const SORTS = [
  { value: "updated", label: "Recently changed" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "title", label: "Title A–Z" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

function filterOf(p: ProjectSummary): Filter {
  const stage = stageOf(p).label;
  if (stage === "Video ready") return "ready";
  if (stage === "Draft") return "draft";
  return "progress";
}

/** Everything a search can match: title, idea, cast names, genre and language. */
const haystack = (p: ProjectSummary) =>
  [p.title, p.idea, ...p.cast, labelOf(GENRES, p.genre), labelOf(LANGUAGES, p.language), stageOf(p).label].join(" ").toLowerCase();

/** The project list with search (press "/" to jump to it), a filter by stage and sorting. */
export function ProjectBrowser({ projects }: { projects: ProjectSummary[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("updated");
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        box.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: projects.length, draft: 0, progress: 0, ready: 0 };
    for (const p of projects) c[filterOf(p)]++;
    return c;
  }, [projects]);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = projects.filter((p) => (filter === "all" || filterOf(p) === filter) && words.every((w) => haystack(p).includes(w)));
    const time = (iso: string) => new Date(iso).getTime();
    return [...list].sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "newest"
          ? time(b.createdAt) - time(a.createdAt)
          : sort === "oldest"
            ? time(a.createdAt) - time(b.createdAt)
            : time(b.updatedAt) - time(a.updatedAt),
    );
  }, [projects, query, filter, sort]);

  const clear = () => {
    setQuery("");
    setFilter("all");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
          <input
            ref={box}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Search by title, idea, character, genre..."
            aria-label="Search projects"
            className={cn(inputClass, "pl-9 pr-16")}
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-white" aria-label="Clear search">
              <X className="size-4" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-white/10 px-1.5 text-[11px] text-zinc-500">/</kbd>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <div className="flex rounded-lg border border-white/10 bg-white/[0.03] p-1" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilter(f.value)}
                aria-pressed={filter === f.value}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm transition",
                  filter === f.value ? "bg-violet-500/20 text-violet-100" : "text-zinc-400 hover:text-zinc-200",
                )}
              >
                {f.label} <span className="text-xs text-zinc-500">{counts[f.value]}</span>
              </button>
            ))}
          </div>
          <div className="w-48 shrink-0">
            <select style={selectStyle} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort projects" className={cn(inputClass, "py-2")}>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {(query || filter !== "all") && (
        <p className="text-sm text-zinc-500">
          {shown.length} of {projects.length} project{projects.length === 1 ? "" : "s"}
          {query && (
            <>
              {" "}
              matching <span className="text-zinc-300">&ldquo;{query}&rdquo;</span>
            </>
          )}
        </p>
      )}

      {shown.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 py-14 text-center">
          <SearchX className="mb-3 size-8 text-zinc-600" />
          <p className="text-zinc-300">No project matches{query ? ` "${query}"` : " this filter"}</p>
          <button type="button" onClick={clear} className={cn(buttonClass.secondary, "mt-4")}>
            Show all projects
          </button>
        </div>
      )}
    </div>
  );
}
