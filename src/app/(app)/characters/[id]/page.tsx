import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Check, Star, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { Badge, buttonClass, Card, Skeleton } from "@/components/ui";
import { CHARACTER_STYLES, CHARACTER_TYPES, labelOf } from "@/lib/constants";
import { getMyCharacter } from "@/lib/data/characters";
import { chooseMainLook, deleteCharacter } from "../actions";
import { MoreLooksForm } from "./more-looks-form";

export default function CharacterPage({ params }: PageProps<"/characters/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem]" />}>
      <CharacterDetail params={params} />
    </Suspense>
  );
}

async function CharacterDetail({ params }: { params: PageProps<"/characters/[id]">["params"] }) {
  const { id } = await params;
  const character = await getMyCharacter(id);
  if (!character) notFound();

  return (
    <>
      <Link href="/characters" className={`${buttonClass.ghost} -ml-3 mb-4`}>
        <ArrowLeft className="size-4" /> All characters
      </Link>

      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="size-16 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            {character.cover && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={character.cover.url} alt="" className="size-full object-cover" />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">{character.name}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone="violet">{labelOf(CHARACTER_STYLES, character.style)}</Badge>
              <Badge>{labelOf(CHARACTER_TYPES, character.type)}</Badge>
              {character.master ? <Badge tone="green">Main look chosen</Badge> : <Badge tone="amber">Pick a main look</Badge>}
            </div>
          </div>
        </div>
        <form action={deleteCharacter}>
          <input type="hidden" name="id" value={character.id} />
          <ConfirmButton message="Delete this character and all its images? This cannot be undone." className={buttonClass.danger}>
            <Trash2 className="size-4" /> Delete
          </ConfirmButton>
        </form>
      </div>

      <section className="mb-10">
        <h2 className="mb-1 font-medium text-white">Choose the main look</h2>
        <p className="mb-4 text-sm text-zinc-400">
          The main look is the face of this character. It will be used as the reference in every scene.
        </p>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {character.images.map((img) => {
            const isMain = character.master?.file === img.file;
            return (
              <div
                key={img.file}
                className={`overflow-hidden rounded-2xl border bg-white/[0.03] ${isMain ? "border-emerald-400/70 ring-2 ring-emerald-400/30" : "border-white/10"}`}
              >
                <a href={img.url} target="_blank" rel="noreferrer" className="block aspect-square bg-white/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={`${character.name} look`} loading="lazy" className="size-full object-cover" />
                </a>
                <div className="p-2">
                  {isMain ? (
                    <p className="flex items-center justify-center gap-1.5 py-2 text-sm font-medium text-emerald-300">
                      <Check className="size-4" /> Main look
                    </p>
                  ) : (
                    <form action={chooseMainLook}>
                      <input type="hidden" name="id" value={character.id} />
                      <input type="hidden" name="file" value={img.file} />
                      <button type="submit" className={`${buttonClass.secondary} w-full py-2`}>
                        <Star className="size-4" /> Use this look
                      </button>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-1 font-medium text-white">Character DNA</h2>
        <p className="mb-4 text-sm text-zinc-400">
          This fixed description is added to every scene so the character always looks the same. Edit it and generate new looks
          until you are happy.
        </p>
        <Card>
          <MoreLooksForm id={character.id} dnaPrompt={character.dnaPrompt} />
        </Card>
      </section>

      <Card className="border-dashed">
        <p className="text-sm font-medium text-zinc-300">Coming next for characters</p>
        <p className="mt-1 text-sm text-zinc-500">
          Character sheet (front, side, back), expressions (happy, angry, surprised), edits with text, and a voice for every
          character.
        </p>
      </Card>
    </>
  );
}
