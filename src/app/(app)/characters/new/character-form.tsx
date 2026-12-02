"use client";

import { useActionState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { buttonClass, FieldError, inputClass, Label } from "@/components/ui";
import { CHARACTER_STYLES, CHARACTER_TYPES, IMAGE_CREDIT_COST, LOOKS_PER_BATCH } from "@/lib/constants";
import { createCharacter } from "../actions";

const COST = LOOKS_PER_BATCH * IMAGE_CREDIT_COST;

export function CharacterForm() {
  const [state, action, pending] = useActionState(createCharacter, undefined);

  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="name">Name</Label>
          <input id="name" name="name" className={inputClass} placeholder="e.g. Leo Boss" maxLength={40} required />
          <FieldError messages={state?.errors?.name} />
        </div>
        <div>
          <Label htmlFor="type">Type</Label>
          <select id="type" name="type" className={inputClass} defaultValue="animal-human">
            {CHARACTER_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <Label htmlFor="description">Describe your character</Label>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={1000}
          className={inputClass}
          placeholder="A lion boss with a big golden mane and a muscular body. Confident, a bit funny, always calm."
          required
        />
        <FieldError messages={state?.errors?.description} />
      </div>

      <div>
        <p className="mb-1.5 text-sm font-medium text-zinc-300">Art style</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {CHARACTER_STYLES.map((s, i) => (
            <label
              key={s.value}
              className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-center text-sm text-zinc-300 transition has-[:checked]:border-violet-500/60 has-[:checked]:bg-violet-500/15 has-[:checked]:text-white"
            >
              <input type="radio" name="style" value={s.value} defaultChecked={i === 0} className="sr-only" />
              {s.label}
            </label>
          ))}
        </div>
      </div>

      <details className="group rounded-lg border border-white/10 bg-white/[0.02] p-4">
        <summary className="cursor-pointer text-sm font-medium text-zinc-300">More details (optional)</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="outfit">Outfit</Label>
            <input id="outfit" name="outfit" className={inputClass} placeholder="black three-piece suit" maxLength={200} />
          </div>
          <div>
            <Label htmlFor="accessories">Accessories</Label>
            <input id="accessories" name="accessories" className={inputClass} placeholder="gold chain, sunglasses" maxLength={200} />
          </div>
          <div>
            <Label htmlFor="personality">Personality / vibe</Label>
            <input id="personality" name="personality" className={inputClass} placeholder="confident, funny" maxLength={200} />
          </div>
        </div>
      </details>

      {state?.message && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{state.message}</p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {pending ? "Designing your character..." : `Generate ${LOOKS_PER_BATCH} looks`}
        </button>
        <span className="text-sm text-zinc-500">
          {pending ? "This usually takes 10 to 60 seconds." : `Uses ${COST} credits.`}
        </span>
      </div>

      <p className="text-xs text-zinc-500">
        Characters must be original. Real people and well-known characters from films, games or cartoons are turned into a new
        design.
      </p>
    </form>
  );
}
