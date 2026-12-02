"use client";

import { useActionState } from "react";
import { Loader2, Plus } from "lucide-react";
import { buttonClass, FieldError, inputClass, Label } from "@/components/ui";
import { ASPECT_RATIOS, GENRES, LANGUAGES } from "@/lib/constants";
import { createProject } from "./actions";

export function NewProjectForm() {
  const [state, action, pending] = useActionState(createProject, undefined);

  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="title">Title</Label>
        <input id="title" name="title" className={inputClass} placeholder="e.g. The lion boss arrives at the mansion" required />
        <FieldError messages={state?.errors?.title} />
      </div>

      <div>
        <Label htmlFor="idea">Idea (optional)</Label>
        <textarea
          id="idea"
          name="idea"
          rows={3}
          className={inputClass}
          placeholder="A lion gangster makes a grand entrance at a mansion, everyone is scared, then he gets scared of a tiny kitten..."
        />
        <FieldError messages={state?.errors?.idea} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="genre">Genre</Label>
          <select id="genre" name="genre" className={inputClass} defaultValue="funny">
            {GENRES.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="language">Language</Label>
          <select id="language" name="language" className={inputClass} defaultValue="roman-urdu">
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="aspectRatio">Format</Label>
          <select id="aspectRatio" name="aspectRatio" className={inputClass} defaultValue="9:16">
            {ASPECT_RATIOS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state?.message && <p className="text-sm text-red-400">{state.message}</p>}

      <button type="submit" disabled={pending} className={buttonClass.primary}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
        Create project
      </button>
    </form>
  );
}
