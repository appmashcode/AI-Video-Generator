"use client";

import { useActionState, useState, useTransition } from "react";
import { Loader2, Plus, Sparkles } from "lucide-react";
import { buttonClass, FieldError, inputClass, Label, selectStyle } from "@/components/ui";
import type { CastRow } from "@/lib/cast";
import { ASPECT_RATIOS, GENRES, LANGUAGES } from "@/lib/constants";
import { suggestProject } from "../suggest-actions";
import { createProject } from "./actions";
import { CastEditor, type PickableCharacter } from "./cast-editor";

export type { PickableCharacter };

export function NewProjectForm({ characters }: { characters: PickableCharacter[] }) {
  const [cast, setCast] = useState<CastRow[]>([]);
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
      const r = await suggestProject({ genre, language, aspectRatio, title, cast: cast.filter((c) => c.name.trim()) });
      if (r.ok) {
        setTitle(r.data.title);
        setIdea(r.data.idea);
      } else setAiError(r.error);
    });

  return (
    <form action={action} className="space-y-4">
      <CastEditor library={characters} rows={cast} onChange={setCast} story={() => ({ genre, language, title, idea })} />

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
        <p className="text-sm text-zinc-400">{cast.some((c) => c.name.trim()) ? "Write your own title and idea, or let AI write a story for this cast." : "Write your own title and idea, or let AI suggest them from the choices above."}</p>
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
