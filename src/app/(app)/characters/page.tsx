import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, UserRound } from "lucide-react";
import { buttonClass, Card, PageHeader, Skeleton } from "@/components/ui";
import { listMyCharacters } from "@/lib/data/characters";
import { CharacterBrowser } from "./character-browser";

export const metadata: Metadata = { title: "Characters" };

export default function CharactersPage() {
  return (
    <>
      <PageHeader
        title="Characters"
        description="Create original AI characters once and keep the same look in every video."
        action={
          <Link href="/characters/new" className={buttonClass.primary}>
            <Plus className="size-4" /> New character
          </Link>
        }
      />
      <Suspense fallback={<LibrarySkeleton />}>
        <Library />
      </Suspense>
    </>
  );
}

async function Library() {
  const characters = await listMyCharacters();
  if (!characters.length) {
    return (
      <Card className="flex flex-col items-center py-14 text-center">
        <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-violet-500/10">
          <UserRound className="size-7 text-violet-400" />
        </span>
        <p className="font-medium text-white">No characters yet</p>
        <p className="mt-1 max-w-sm text-sm text-zinc-500">
          Describe a character and AI will draw 4 looks. Pick your favourite and use it in every video.
        </p>
        <Link href="/characters/new" className={`${buttonClass.primary} mt-6`}>
          <Plus className="size-4" /> Create your first character
        </Link>
      </Card>
    );
  }
  return (
    <CharacterBrowser
      characters={characters.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        style: c.style,
        description: c.description,
        outfit: c.outfit,
        personality: c.personality,
        details: c.dnaPrompt.slice(0, 600),
        voice: c.voice,
        coverUrl: c.cover?.url ?? null,
        hasMaster: !!c.master,
        updatedAt: c.updatedAt,
      }))}
    />
  );
}

function LibrarySkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-11" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="aspect-[4/5]" />
        ))}
      </div>
    </div>
  );
}
