import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { buttonClass, Card, PageHeader, Skeleton } from "@/components/ui";
import { listMyCharacters } from "@/lib/data/characters";
import { NewProjectForm } from "../new-project-form";

export const metadata: Metadata = { title: "New project" };

export default function NewProjectPage() {
  return (
    <>
      <Link href="/projects" className={`${buttonClass.ghost} -ml-3 mb-4`}>
        <ArrowLeft className="size-4" /> All projects
      </Link>
      <PageHeader title="New project" description="Set up the cast, pick a genre and format, then write or generate the idea." />
      <Card className="max-w-5xl">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <FormWithCharacters />
        </Suspense>
      </Card>
    </>
  );
}

async function FormWithCharacters() {
  const characters = await listMyCharacters();
  return <NewProjectForm characters={characters.map((c) => ({ id: c.id, name: c.name, imageUrl: c.cover?.url ?? null, voice: c.voice }))} />;
}
