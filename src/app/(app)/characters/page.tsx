import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, UserRound } from "lucide-react";
import { Badge, buttonClass, Card, PageHeader, Skeleton } from "@/components/ui";
import { CHARACTER_STYLES, labelOf } from "@/lib/constants";
import { listMyCharacters } from "@/lib/data/characters";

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
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {characters.map((c) => (
        <Link
          key={c.id}
          href={`/characters/${c.id}`}
          className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition hover:border-violet-500/40"
        >
          <div className="aspect-square bg-white/5">
            {c.cover && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.cover.url} alt={c.name} className="size-full object-cover transition group-hover:scale-[1.02]" />
            )}
          </div>
          <div className="space-y-2 p-3">
            <p className="truncate font-medium text-white">{c.name}</p>
            <div className="flex flex-wrap gap-1.5">
              <Badge>{labelOf(CHARACTER_STYLES, c.style)}</Badge>
              {!c.master && <Badge tone="amber">Pick a look</Badge>}
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

function LibrarySkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="aspect-[4/5]" />
      ))}
    </div>
  );
}
