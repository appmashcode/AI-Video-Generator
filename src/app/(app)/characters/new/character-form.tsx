"use client";

import { useActionState, useState, useTransition } from "react";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { buttonClass, FieldError, inputClass, Label, selectStyle } from "@/components/ui";
import { CHARACTER_STYLES, CHARACTER_TYPES, LOOKS_PER_BATCH } from "@/lib/constants";
import { suggestCharacter } from "../../suggest-actions";
import { createCharacter } from "../actions";
import { SamplePicker } from "./sample-picker";

export function CharacterForm() {
  const [state, action, pending] = useActionState(createCharacter, undefined);
  const [type, setType] = useState<string>("animal-human");
  const [style, setStyle] = useState<string>(CHARACTER_STYLES[0].value);
  const [fields, setFields] = useState({ name: "", description: "", outfit: "", accessories: "", personality: "" });
  const [details, setDetails] = useState(false);
  const [suggesting, startSuggest] = useTransition();
  const [aiError, setAiError] = useState<string | null>(null);
  const set = (key: keyof typeof fields) => (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value }));

  // Fills every field from the type and style above (a name already typed is kept as a hint).
  const generate = () =>
    startSuggest(async () => {
      setAiError(null);
      const r = await suggestCharacter({ type, style, name: fields.name });
      if (r.ok) {
        setFields(r.data);
        setDetails(true);
      } else setAiError(r.error);
    });

  return (
    <form action={action} className="space-y-5">
      <SamplePicker
        onRead={({ type, style, name, description, outfit, accessories, personality }) => {
          setType(type);
          setStyle(style);
          setFields({ name, description, outfit, accessories, personality });
          setDetails(true);
        }}
      />

      <div>
        <Label htmlFor="type">Type</Label>
        <select style={selectStyle} id="type" name="type" className={inputClass} value={type} onChange={(e) => setType(e.target.value)}>
          {CHARACTER_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <p className="mb-1.5 text-sm font-medium text-zinc-300">Art style</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {CHARACTER_STYLES.map((s) => (
            <label
              key={s.value}
              className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-center text-sm text-zinc-300 transition has-[:checked]:border-violet-500/60 has-[:checked]:bg-violet-500/15 has-[:checked]:text-white"
            >
              <input type="radio" name="style" value={s.value} checked={style === s.value} onChange={() => setStyle(s.value)} className="sr-only" />
              {s.label}
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        <p className="text-sm text-zinc-400">Describe your own character, or let AI invent one from the choices above.</p>
        <button type="button" onClick={generate} disabled={suggesting} className={buttonClass.secondary}>
          {suggesting ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4 text-violet-300" />}
          {suggesting ? "Thinking..." : "Generate with AI"}
        </button>
      </div>
      {aiError && <p className="text-sm text-red-300">{aiError}</p>}

      <div>
        <Label htmlFor="name">Name</Label>
        <input id="name" name="name" value={fields.name} onChange={set("name")} className={inputClass} placeholder="e.g. Leo Boss" maxLength={40} required />
        <FieldError messages={state?.errors?.name} />
      </div>

      <div>
        <Label htmlFor="description">Describe your character</Label>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={1000}
          value={fields.description}
          onChange={set("description")}
          className={inputClass}
          placeholder="A lion boss with a big golden mane and a muscular body. Confident, a bit funny, always calm."
          required
        />
        <FieldError messages={state?.errors?.description} />
      </div>

      <details open={details} onToggle={(e) => setDetails(e.currentTarget.open)} className="rounded-lg border border-white/10 bg-white/[0.02] p-4">
        <summary className="cursor-pointer text-sm font-medium text-zinc-300">More details (optional)</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="outfit">Outfit</Label>
            <input id="outfit" name="outfit" value={fields.outfit} onChange={set("outfit")} className={inputClass} placeholder="black three-piece suit" maxLength={200} />
          </div>
          <div>
            <Label htmlFor="accessories">Accessories</Label>
            <input id="accessories" name="accessories" value={fields.accessories} onChange={set("accessories")} className={inputClass} placeholder="gold chain, sunglasses" maxLength={200} />
          </div>
          <div>
            <Label htmlFor="personality">Personality / vibe</Label>
            <input id="personality" name="personality" value={fields.personality} onChange={set("personality")} className={inputClass} placeholder="confident, funny" maxLength={200} />
          </div>
        </div>
      </details>

      {state?.message && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{state.message}</p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending || suggesting} className={buttonClass.primary}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {pending ? "Designing your character..." : `Generate ${LOOKS_PER_BATCH} looks`}
        </button>
        <span className="text-sm text-zinc-500">
          {pending ? "This usually takes 10 to 60 seconds." : `Uses ${LOOKS_PER_BATCH} of today's free images.`}
        </span>
      </div>

      <p className="text-xs text-zinc-500">
        Characters must be original. Real people and well-known characters from films, games or cartoons are turned into a new
        design.
      </p>
    </form>
  );
}
