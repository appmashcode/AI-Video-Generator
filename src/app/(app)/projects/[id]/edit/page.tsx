import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Monitor } from "lucide-react";
import { buttonClass, Card, Skeleton } from "@/components/ui";
import { getEditorData } from "@/lib/data/editor";
import { getMyProject } from "@/lib/data/projects";
import { Editor } from "./editor";

export async function generateMetadata({ params }: PageProps<"/projects/[id]/edit">): Promise<Metadata> {
  const project = await getMyProject((await params).id);
  return { title: project?.title ? `Edit: ${project.title}` : "Editor" };
}

export default function EditPage({ params }: PageProps<"/projects/[id]/edit">) {
  return (
    <Suspense fallback={<Skeleton className="h-[80vh]" />}>
      <EditorLoader params={params} />
    </Suspense>
  );
}

async function EditorLoader({ params }: { params: PageProps<"/projects/[id]/edit">["params"] }) {
  const { id } = await params;
  const data = await getEditorData(id);
  if (!data) {
    // The project exists but has no script yet: send the creator back to make one.
    if (await getMyProject(id)) {
      return (
        <Card className="mx-auto max-w-lg text-center">
          <p className="font-medium text-white">Write a script first</p>
          <p className="mt-1 text-sm text-zinc-400">The editor works on the scenes of your script.</p>
          <Link href={`/projects/${id}`} className={`${buttonClass.primary} mt-4`}>
            <ArrowLeft className="size-4" /> Back to project
          </Link>
        </Card>
      );
    }
    notFound();
  }
  return (
    <>
      <p className="mb-4 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-zinc-400 lg:hidden">
        <Monitor className="size-4" /> The editor works best on a computer screen.
      </p>
      <Editor data={data} />
    </>
  );
}
