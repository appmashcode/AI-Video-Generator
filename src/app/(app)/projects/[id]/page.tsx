import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Globe2, Scissors, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { Badge, buttonClass, Card, Skeleton } from "@/components/ui";
import { ASPECT_RATIOS, GENRES, LANGUAGES, labelOf } from "@/lib/constants";
import { getProjectWorkspace } from "@/lib/data/project-workspace";
import { getMyProject } from "@/lib/data/projects";
import { deleteProject } from "../actions";
import { CastPicker } from "./cast-picker";
import { FinishPanel } from "./finish-panel";
import { RenderPanel } from "./render-panel";
import { VoicePanel } from "./voice-panel";
import { GenerateAllKeyframes } from "./keyframe-panel";
import { SceneCard } from "./scene-card";
import { AddSounds } from "./scene-sounds";
import { MakeAllTalking } from "./talk-button";
import { AnimateAll } from "./animate-button";
import { ScriptForm } from "./script-form";

/** The tab shows the project's own title. */
export async function generateMetadata({ params }: PageProps<"/projects/[id]">): Promise<Metadata> {
  const project = await getMyProject((await params).id);
  return { title: project?.title || "Project" };
}

export default function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem]" />}>
      <ProjectDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function Section({ step, title, description, children }: { step: number; title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-zinc-300">{step}</span>
        <div>
          <h2 className="font-medium text-white">{title}</h2>
          <p className="text-sm text-zinc-400">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

async function ProjectDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/projects/[id]">["params"];
  searchParams: PageProps<"/projects/[id]">["searchParams"];
}) {
  const { id } = await params;
  const note = (await searchParams).note;
  const ws = await getProjectWorkspace(id);
  if (!ws) notFound();
  const { project, script, finish } = ws;

  const allPrompts = script?.scenes
    .map((s) => `SCENE ${s.number} (${s.durationSec}s)\nIMAGE PROMPT:\n${s.imagePrompt}\n\nVIDEO PROMPT:\n${s.videoPrompt}`)
    .join("\n\n---\n\n");

  return (
    <>
      <Link href="/projects" className={`${buttonClass.ghost} -ml-3 mb-4`}>
        <ArrowLeft className="size-4" /> All projects
      </Link>

      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">{project.title}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="accent">{labelOf(GENRES, project.genre)}</Badge>
            <Badge>{labelOf(LANGUAGES, project.language)}</Badge>
            <Badge>{labelOf(ASPECT_RATIOS, project.aspectRatio)}</Badge>
            <Badge tone="amber">{project.status}</Badge>
          </div>
          {project.idea && <p className="mt-4 max-w-3xl whitespace-pre-wrap text-sm text-zinc-400">{project.idea}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {script && (
            <Link href={`/projects/${project.id}/edit`} className={buttonClass.primary}>
              <Scissors className="size-4" /> Open editor
            </Link>
          )}
          <form action={deleteProject}>
            <input type="hidden" name="id" value={project.id} />
            <ConfirmButton heading="Delete project?" message="The project, its scenes, images, voices and clips are removed. This cannot be undone." className={buttonClass.danger}>
              <Trash2 className="size-4" /> Delete
            </ConfirmButton>
          </form>
        </div>
      </div>

      {typeof note === "string" && note && (
        <p className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">{note.slice(0, 300)}</p>
      )}

      <Section step={1} title="Cast" description="Who is in the story and which part they play: hero, heroine, villain... The script is written around them.">
        <Card>
          <CastPicker
            projectId={project.id}
            library={ws.library}
            initial={ws.roles}
            story={{ genre: project.genre, language: project.language, title: project.title, idea: project.idea ?? "" }}
          />
        </Card>
      </Section>

      <Section
        step={2}
        title="Script"
        description={
          script
            ? `${script.scenes.length} scenes · about ${script.totalSeconds} seconds`
            : "AI writes the story, dialogues and camera directions, one scene per AI clip."
        }
      >
        {script && (
          <Card className="mb-4">
            <p className="text-lg font-medium text-white">{script.title}</p>
            {script.logline && <p className="mt-1 text-sm text-zinc-400">{script.logline}</p>}
            {script.world && (
              <p className="mt-3 flex gap-2 border-t border-white/10 pt-3 text-sm text-zinc-400" title="Every keyframe is drawn in this world, so the shots look like one video">
                <Globe2 className="mt-0.5 size-4 shrink-0 text-zinc-500" />
                <span>
                  <span className="text-zinc-300">World:</span> {script.world}
                </span>
              </p>
            )}
          </Card>
        )}
        <Card>
          {project.source === "voice" ? (
            <p className="text-sm text-zinc-400">
              Made from your recording: each scene follows the timing of your voice. Edit a scene below to change what it shows.
            </p>
          ) : script ? (
            <details>
              <summary className="cursor-pointer text-sm font-medium text-zinc-300">Rewrite the script</summary>
              <div className="mt-4">
                <ScriptForm projectId={project.id} targetSeconds={ws.targetSeconds} instructions={script.instructions} hasScript />
              </div>
            </details>
          ) : (
            <ScriptForm projectId={project.id} targetSeconds={ws.targetSeconds} hasScript={false} />
          )}
        </Card>
      </Section>

      {script && (
        <Section
          step={3}
          title="Scenes and prompts"
          description="Make a keyframe (first frame) for each scene. Speaking scenes can talk for free on this PC (after the AI voices are made), or animate a scene in Kling or Dreamina with the video prompt and upload the clip. Scenes without a clip use the keyframe with a slow zoom."
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <GenerateAllKeyframes projectId={project.id} missing={script.scenes.length - script.keyframesDone} />
            <MakeAllTalking projectId={project.id} scenes={script.scenes} />
            <AnimateAll projectId={project.id} scenes={script.scenes} />
            <AddSounds projectId={project.id} hasSounds={script.scenes.some((s) => s.sounds.length > 0)} />
            <CopyButton text={allPrompts ?? ""} label="Copy all prompts" className="ml-auto" />
          </div>
          <div className="space-y-4">
            {script.scenes.map((scene) => (
              <SceneCard key={scene.id} projectId={project.id} scene={scene} aspectRatio={project.aspectRatio} />
            ))}
          </div>
        </Section>
      )}

      {script && finish && (
        <>
          <Section step={4} title="Voice" description="Choose where the voice comes from.">
            <Card>
              <VoicePanel projectId={project.id} voice={finish.voice} language={project.language} />
            </Card>
          </Section>

          <Section step={5} title="Music and captions" description="Optional background music and burned-in captions.">
            <Card>
              <FinishPanel projectId={project.id} finish={finish} />
            </Card>
          </Section>

          <Section step={6} title="Render" description="Join every scene with the voice, captions and music into one video.">
            <Card>
              <RenderPanel projectId={project.id} render={finish.render} issues={finish.issues} />
            </Card>
          </Section>
        </>
      )}

      {script && (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium text-white">
              <Scissors className="size-4 text-sea-400" /> Editor
            </p>
            <p className="mt-1 text-xs text-zinc-400">Reorder and trim scenes, edit captions, add text, transitions and audio levels, then export.</p>
          </div>
          <Link href={`/projects/${project.id}/edit`} className={buttonClass.secondary}>
            Open editor
          </Link>
        </Card>
      )}
    </>
  );
}
