import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Clapperboard, Plus } from "lucide-react";
import { buttonClass, Card, PageHeader, Skeleton } from "@/components/ui";
import { listMyProjects } from "@/lib/data/projects";
import { ProjectBrowser } from "./project-browser";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <>
      <PageHeader
        title="Projects"
        description="Each video is a project: script, characters, clips and the final render live here."
        action={
          <Link href="/projects/new" className={buttonClass.primary}>
            <Plus className="size-4" /> New project
          </Link>
        }
      />
      <Suspense fallback={<ProjectGridSkeleton />}>
        <ProjectGrid />
      </Suspense>
    </>
  );
}

async function ProjectGrid() {
  const projects = await listMyProjects();
  if (!projects.length) {
    return (
      <Card className="flex flex-col items-center py-14 text-center">
        <Clapperboard className="mb-3 size-8 text-zinc-600" />
        <p className="text-zinc-300">No projects yet</p>
        <p className="mt-1 text-sm text-zinc-500">Start with a cast and an idea; AI writes the script.</p>
        <Link href="/projects/new" className={`${buttonClass.primary} mt-5`}>
          <Plus className="size-4" /> Create your first project
        </Link>
      </Card>
    );
  }
  return <ProjectBrowser projects={projects} />;
}

function ProjectGridSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-11" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-80" />
        ))}
      </div>
    </div>
  );
}
