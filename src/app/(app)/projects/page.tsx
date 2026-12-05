import type { Metadata } from "next";
import { Suspense } from "react";
import { Clapperboard } from "lucide-react";
import { ProjectCard } from "@/components/project-card";
import { Card, PageHeader, Skeleton } from "@/components/ui";
import { listMyCharacters } from "@/lib/data/characters";
import { listMyProjects } from "@/lib/data/projects";
import { NewProjectForm } from "./new-project-form";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <>
      <PageHeader title="Projects" description="Each video is a project: script, characters, clips and the final render live here." />

      <Card className="mb-10">
        <h2 className="mb-4 font-medium text-white">New project</h2>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <NewProjectWithCharacters />
        </Suspense>
      </Card>

      <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-zinc-500">Your projects</h2>
      <Suspense fallback={<ProjectGridSkeleton />}>
        <ProjectGrid />
      </Suspense>
    </>
  );
}

async function NewProjectWithCharacters() {
  const characters = await listMyCharacters();
  return <NewProjectForm characters={characters.map((c) => ({ id: c.id, name: c.name, imageUrl: c.cover?.url ?? null, voice: c.voice }))} />;
}

async function ProjectGrid() {
  const projects = await listMyProjects();
  if (!projects.length) {
    return (
      <Card className="flex flex-col items-center py-12 text-center">
        <Clapperboard className="mb-3 size-8 text-zinc-600" />
        <p className="text-zinc-300">No projects yet</p>
        <p className="mt-1 text-sm text-zinc-500">Fill in the form above to create your first project.</p>
      </Card>
    );
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {projects.map((p) => (
        <ProjectCard key={p.id} project={p} />
      ))}
    </div>
  );
}

function ProjectGridSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-36" />
      ))}
    </div>
  );
}
