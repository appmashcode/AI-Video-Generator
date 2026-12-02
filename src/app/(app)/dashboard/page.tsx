import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Clapperboard, Mic, Plus, UserRound } from "lucide-react";
import { ProjectCard } from "@/components/project-card";
import { buttonClass, Card, Skeleton } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { countMyProjects, listMyProjects } from "@/lib/data/projects";

export const metadata: Metadata = { title: "Dashboard" };

const quickActions = [
  { href: "/projects", icon: Plus, title: "New video project", text: "Pick an idea, genre and format", ready: true },
  { href: "/characters", icon: UserRound, title: "Create a character", text: "Design your own original AI character", ready: true },
  { href: "/voice-to-video", icon: Mic, title: "Voice → Video", text: "Upload a voiceover, get a captioned video", ready: true },
];

export default function DashboardPage() {
  return (
    <>
      <Suspense fallback={<Skeleton className="mb-8 h-16 w-80" />}>
        <Greeting />
      </Suspense>

      <div className="mb-10 grid gap-4 sm:grid-cols-3">
        {quickActions.map(({ href, icon: Icon, title, text, ready }) => (
          <Link key={href} href={href} className="group">
            <Card className="h-full transition group-hover:border-violet-500/40">
              <div className="mb-3 flex items-center justify-between">
                <Icon className="size-5 text-violet-400" />
                {!ready && <span className="text-[10px] uppercase tracking-wide text-zinc-500">Soon</span>}
              </div>
              <p className="font-medium text-white">{title}</p>
              <p className="mt-1 text-sm text-zinc-400">{text}</p>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Recent projects</h2>
        <Link href="/projects" className={buttonClass.ghost}>
          View all <ArrowRight className="size-4" />
        </Link>
      </div>
      <Suspense fallback={<Skeleton className="h-36" />}>
        <RecentProjects />
      </Suspense>
    </>
  );
}

async function Greeting() {
  const [user, count] = await Promise.all([getCurrentUser(), countMyProjects()]);
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight text-white">Welcome back, {user.name.split(" ")[0]} 👋</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {count} project{count === 1 ? "" : "s"} · {user.credits} credits
      </p>
    </div>
  );
}

async function RecentProjects() {
  const projects = await listMyProjects(3);
  if (!projects.length) {
    return (
      <Card className="flex flex-col items-center py-10 text-center">
        <Clapperboard className="mb-3 size-8 text-zinc-600" />
        <p className="text-zinc-300">Create your first project</p>
        <Link href="/projects" className={`${buttonClass.primary} mt-4`}>
          <Plus className="size-4" /> New project
        </Link>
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
