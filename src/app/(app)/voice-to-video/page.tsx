import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectCard } from "@/components/project-card";
import { Card, PageHeader, Skeleton } from "@/components/ui";
import { listMyCharacters } from "@/lib/data/characters";
import { listMyProjects } from "@/lib/data/projects";
import { VoiceToVideoForm } from "./voice-form";

export const metadata: Metadata = { title: "Voice → Video" };

const STEPS = [
  "Upload your voiceover",
  "AI writes down what you said, with timing",
  "It cuts the voice into scenes and plans a picture for each",
  "Images are drawn, then you render with captions and music",
];

export default function VoiceToVideoPage() {
  return (
    <>
      <PageHeader title="Voice → Video" description="Upload your voice and get a ready project: scenes, images and captions that follow what you say." />
      <ol className="mb-6 grid gap-2 text-sm text-zinc-400 sm:grid-cols-4">
        {STEPS.map((step, i) => (
          <li key={step} className="flex gap-2 rounded-lg border border-white/10 bg-white/[0.02] p-3">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-violet-500/20 text-xs text-violet-200">{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <Card className="mb-10">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <FormWithCharacters />
        </Suspense>
      </Card>
      <Suspense fallback={null}>
        <RecentVoiceProjects />
      </Suspense>
    </>
  );
}

async function FormWithCharacters() {
  const characters = await listMyCharacters();
  const library = characters.map((c) => ({ id: c.id, name: c.name, imageUrl: c.cover?.url ?? null, style: c.style, voice: c.voice }));
  return <VoiceToVideoForm library={library} />;
}

async function RecentVoiceProjects() {
  const projects = (await listMyProjects()).filter((p) => p.source === "voice").slice(0, 6);
  if (!projects.length) return null;
  return (
    <>
      <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-zinc-500">Your voice videos</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </div>
    </>
  );
}
