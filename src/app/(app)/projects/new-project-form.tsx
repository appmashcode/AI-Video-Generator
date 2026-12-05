"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { Check, ImageIcon, Loader2, Plus, Sparkles } from "lucide-react";
import { buttonClass, FieldError, inputClass, Label, selectStyle } from "@/components/ui";
import { ASPECT_RATIOS, GENRES, LANGUAGES, MAX_PROJECT_CHARACTERS } from "@/lib/constants";
import { suggestProject } from "../suggest-actions";
import { createProject } from "./actions";

export type PickableCharacter = { id: string; name: string; imageUrl: string | null };

export function NewProjectForm({ characters }: { characters: PickableCharacter[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX_PROJECT_CHARACTERS ? [...p, id] : p));
  const [state, action, pending] = useActionState(createProject, undefined);
  const [genre, setGenre] = useState<string>("funny");
  const [language, setLanguage] = useState<string>("roman-urdu");
  const [aspectRatio, setAspectRatio] = useState<string>("9:16");
  const [title, setTitle] = useState("");
  const [idea, setIdea] = useState("");
  const [suggesting, startSuggest] = useTransition();
  const [aiError, setAiError] = useState<string | null>(null);

  // Fills title and idea from the choices above (keeps a title the creator already typed as a hint).
  const generate = () =>
    startSuggest(async () => {
      setAiError(null);
      const r = await suggestProject({ genre, language, aspectRatio, title, characterIds: picked });
      if (r.ok) {
        setTitle(r.data.title);
        setIdea(r.data.idea);
      } else setAiError(r.error);
    });

  return (
    <form action={action} className="space-y-4">
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-zinc-300">
            Characters <span className="font-normal text-zinc-500">(pick who stars in the video, up to {MAX_PROJECT_CHARACTERS})</span>
          </p>
          <Link href="/characters/new" className="text-xs text-violet-300 hover:text-violet-200">
            + New character
          </Link>
        </div>
        {characters.length ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">
            {characters.map((c) => {
              const on = picked.includes(c.id);
              const order = picked.indexOf(c.id) + 1;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggle(c.id)}
                  aria-pressed={on}
                  className={`group relative overflow-hidden rounded-xl border text-left transition ${on ? "border-violet-500 ring-2 ring-violet-500/40" : "border-white/10 hover:border-white/25"}`}
                >
                  <div className="aspect-square bg-white/[0.03]">
                    {c.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.imageUrl} alt={c.name} className="size-full object-cover" />
                    ) : (
                      <div className="flex size-full items-center justify-center text-zinc-600">
                        <ImageIcon className="size-5" />
                      </div>
                    )}
                  </div>
                  <p className="truncate px-2 py-1.5 text-xs text-zinc-200">{c.name}</p>
                  {on && (
                    <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-violet-500 text-xs font-semibold text-white">
                      {picked.length > 1 ? order : <Check className="size-3.5" />}
                    </span>
                  )}
                  {on && <input type="hidden" name="characterIds" value={c.id} />}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-white/10 px-3 py-4 text-sm text-zinc-500">
            No characters yet. <Link href="/characters/new" className="text-violet-300 hover:text-violet-200">Create one</Link> first, or make a video without one.
          </p>
        )}
      </div>

      <div className="grid gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="genre">Genre</Label>
          <select style={selectStyle} id="genre" name="genre" className={inputClass} value={genre} onChange={(e) => setGenre(e.target.value)}>
            {GENRES.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="language">Language</Label>
          <select style={selectStyle} id="language" name="language" className={inputClass} value={language} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="aspectRatio">Format</Label>
          <select style={selectStyle} id="aspectRatio" name="aspectRatio" className={inputClass} value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value)}>
            {ASPECT_RATIOS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        <p className="text-sm text-zinc-400">{picked.length ? "Write your own title and idea, or let AI write a story starring the characters you picked." : "Write your own title and idea, or let AI suggest them from the choices above."}</p>
        <button type="button" onClick={generate} disabled={suggesting} className={buttonClass.secondary}>
          {suggesting ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4 text-violet-300" />}
          {suggesting ? "Thinking..." : "Generate with AI"}
        </button>
      </div>
      {aiError && <p className="text-sm text-red-300">{aiError}</p>}

      <div>
        <Label htmlFor="title">Title</Label>
        <input
          id="title"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
          placeholder="e.g. The lion boss arrives at the mansion"
          required
        />
        <FieldError messages={state?.errors?.title} />
      </div>

      <div>
        <Label htmlFor="idea">Idea (optional)</Label>
        <textarea
          id="idea"
          name="idea"
          rows={3}
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          className={inputClass}
          placeholder="A lion gangster makes a grand entrance at a mansion, everyone is scared, then he gets scared of a tiny kitten..."
        />
        <FieldError messages={state?.errors?.idea} />
      </div>

      {state?.message && <p className="text-sm text-red-400">{state.message}</p>}

      <button type="submit" disabled={pending || suggesting} className={buttonClass.primary}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
        Create project
      </button>
    </form>
  );
}
