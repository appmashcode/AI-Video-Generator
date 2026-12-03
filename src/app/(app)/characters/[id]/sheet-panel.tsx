"use client";

import { useActionState } from "react";
import { ImageIcon, Loader2, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import { buttonClass, Card, cn, inputClass } from "@/components/ui";
import { AiFillButton } from "@/components/ai-fill-button";
import { VoiceSelect } from "@/components/voice-select";
import { EXPRESSIONS, SHEET_VIEWS } from "@/lib/constants";
import { editCharacterLook, makeSheet, setCharacterVoice } from "../sheet-actions";

type Item = { kind: string; url: string };

function Grid({
  id,
  group,
  kinds,
  items,
  square,
}: {
  id: string;
  group: "sheet" | "expressions";
  kinds: readonly { value: string; label: string }[];
  items: Item[];
  square?: boolean;
}) {
  const [state, action, pending] = useActionState(makeSheet, undefined);
  const byKind = new Map(items.map((i) => [i.kind, i.url]));
  const missing = kinds.filter((k) => !byKind.has(k.value)).length;

  return (
    <div className="space-y-3">
      <div className={cn("grid gap-3", group === "sheet" ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3 sm:grid-cols-6")}>
        {kinds.map((k) => {
          const url = byKind.get(k.value);
          const tall = group === "sheet" && k.value !== "closeup" && !square;
          return (
            <form key={k.value} action={action} className="space-y-1.5">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="what" value={`${group}:${k.value}`} />
              <div className={cn("relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]", tall ? "aspect-[3/4]" : "aspect-square")}>
                {url ? (
                  <a href={url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={k.label} className="size-full object-cover" />
                  </a>
                ) : (
                  <div className="flex size-full items-center justify-center text-zinc-600">
                    <ImageIcon className="size-5" />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs text-zinc-300">{k.label}</span>
                <button type="submit" disabled={pending} title={url ? "Redo" : "Make"} className="rounded p-1 text-zinc-500 hover:bg-white/5 hover:text-white disabled:opacity-40">
                  {url ? <RefreshCw className="size-3.5" /> : <Sparkles className="size-3.5" />}
                </button>
              </div>
            </form>
          );
        })}
      </div>
      <form action={action} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="what" value={group} />
        <button type="submit" disabled={pending} className={buttonClass.secondary}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {pending ? "Drawing..." : items.length ? `Redo all ${kinds.length}` : `Make all ${kinds.length}`}
        </button>
        <span className="text-xs text-zinc-500">
          {pending ? "About 5 to 30 seconds each." : `Uses ${missing || kinds.length} of today's free images.`}
        </span>
        {state?.ok && <span className="text-sm text-emerald-300">{state.ok}</span>}
        {state?.error && <span className="text-sm text-red-300">{state.error}</span>}
      </form>
    </div>
  );
}

function EditForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(editCharacterLook, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="flex justify-end">
        <AiFillButton targetId="edit-instruction" kind="character-edit" characterId={id} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="edit-instruction" name="instruction" maxLength={300} placeholder='e.g. "make the suit red" or "remove the sunglasses"' className={inputClass} required />
        <button type="submit" disabled={pending} className={cn(buttonClass.primary, "shrink-0")}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          {pending ? "Editing..." : "Make new version"}
        </button>
      </div>
      <p className="text-xs text-zinc-500">The new version becomes the main look. Older versions stay in the list above, so you can go back.</p>
      {state?.ok && <p className="text-sm text-emerald-300">{state.ok}</p>}
      {state?.error && <p className="text-sm text-red-300">{state.error}</p>}
    </form>
  );
}

export function SheetPanel({
  id,
  hasMaster,
  sheet,
  expressions,
  outdated,
  voice,
}: {
  id: string;
  hasMaster: boolean;
  sheet: Item[];
  expressions: Item[];
  outdated: boolean;
  voice: string | null;
}) {
  if (!hasMaster) {
    return (
      <Card className="border-dashed text-sm text-zinc-400">Choose a main look above first. The sheet, expressions and edits are drawn from it.</Card>
    );
  }
  return (
    <div className="space-y-10">
      {outdated && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          The main look changed after the sheet and expressions were made. Redo them so they match.
        </p>
      )}
      <section>
        <h2 className="mb-1 font-medium text-white">Character sheet</h2>
        <p className="mb-4 text-sm text-zinc-400">The same character from every side. Close-up shots in your videos use the close-up.</p>
        <Grid id={id} group="sheet" kinds={SHEET_VIEWS} items={sheet} />
      </section>
      <section>
        <h2 className="mb-1 font-medium text-white">Expressions</h2>
        <p className="mb-4 text-sm text-zinc-400">
          When a scene says the character is scared, laughing, angry and so on, its keyframe uses the matching face.
        </p>
        <Grid id={id} group="expressions" kinds={EXPRESSIONS} items={expressions} />
      </section>
      <section>
        <h2 className="mb-1 font-medium text-white">Edit with text</h2>
        <p className="mb-4 text-sm text-zinc-400">Change one thing without starting over.</p>
        <Card>
          <EditForm id={id} />
        </Card>
      </section>
      <section>
        <h2 className="mb-1 font-medium text-white">Voice</h2>
        <p className="mb-4 text-sm text-zinc-400">Used automatically for this character&apos;s lines in every project (you can still change it per project).</p>
        <form action={setCharacterVoice} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={id} />
          <VoiceSelect name="voice" defaultValue={voice ?? ""} allowAutomatic className="max-w-md" />
          <button type="submit" className={buttonClass.secondary}>
            Save voice
          </button>
          {voice && <span className="text-xs text-emerald-300">Saved: {voice}</span>}
        </form>
      </section>
    </div>
  );
}
