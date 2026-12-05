"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ImageIcon, Loader2, Plus, Sparkles, X } from "lucide-react";
import { buttonClass, cn, inputClass, selectStyle } from "@/components/ui";
import type { CastRow } from "@/lib/cast";
import { CAST_ROLES, MAX_PROJECT_CHARACTERS } from "@/lib/constants";
import { suggestCast } from "../suggest-actions";

export type PickableCharacter = { id: string; name: string; imageUrl: string | null };
export type StoryContext = { genre: string; language: string; title?: string; idea?: string };

/**
 * The story's cast: up to 8 characters, each with a name, a part (hero, villain...) and one line about
 * them. A member can be one of the creator's saved characters (its look is used) or a new one that AI
 * designs. Sends the cast as JSON in a hidden field named "cast".
 */
export function CastEditor({
  library,
  rows,
  onChange,
  story,
}: {
  library: PickableCharacter[];
  rows: CastRow[];
  onChange: (rows: CastRow[]) => void;
  story: () => StoryContext;
}) {
  const [suggesting, startSuggest] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const full = rows.length >= MAX_PROJECT_CHARACTERS;
  const byId = new Map(library.map((c) => [c.id, c]));

  const update = (i: number, patch: Partial<CastRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));
  const addEmpty = () => !full && onChange([...rows, { name: "", role: rows.length ? "side" : "hero", about: "", characterId: null }]);
  const toggleSaved = (c: PickableCharacter) => {
    const at = rows.findIndex((r) => r.characterId === c.id);
    if (at >= 0) return remove(at);
    if (full) return;
    onChange([...rows, { name: c.name, role: rows.length ? "side" : "hero", about: "", characterId: c.id }]);
  };

  // AI fills in the parts of the members already here and adds the characters the story still needs.
  const suggest = () =>
    startSuggest(async () => {
      setError(null);
      const r = await suggestCast({ ...story(), current: rows.filter((x) => x.name.trim()) });
      if (!r.ok) return setError(r.error);
      const next = rows.filter((x) => x.name.trim()).map((x) => ({ ...x }));
      for (const s of r.data) {
        const same = next.find((x) => x.name.trim().toLowerCase() === s.name.toLowerCase());
        if (same) {
          same.role = s.role;
          if (!same.about) same.about = s.about;
        } else if (next.length < MAX_PROJECT_CHARACTERS) next.push({ name: s.name, role: s.role, about: s.about, characterId: null });
      }
      onChange(next);
    });

  const saved = rows.filter((r) => r.name.trim());

  return (
    <div className="space-y-3">
      <input type="hidden" name="cast" value={JSON.stringify(saved)} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-zinc-300">
          Cast{" "}
          <span className="font-normal text-zinc-500">
            ({rows.length} of {MAX_PROJECT_CHARACTERS}) · who plays which part
          </span>
        </p>
        <button type="button" onClick={suggest} disabled={suggesting} className={cn(buttonClass.secondary, "px-3 py-1.5 text-xs")}>
          {suggesting ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5 text-violet-300" />}
          {suggesting ? "Casting..." : rows.length ? "Complete the cast with AI" : "Suggest a cast with AI"}
        </button>
      </div>

      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((r, i) => {
            const linked = r.characterId ? byId.get(r.characterId) : undefined;
            return (
              <li key={i} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-2 sm:grid-cols-[2.5rem_9rem_8rem_1fr_auto]">
                <span className="flex size-10 items-center justify-center overflow-hidden rounded-full bg-violet-500/15 text-sm font-semibold text-violet-200">
                  {linked?.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- small thumbnail from our own API
                    <img src={linked.imageUrl} alt="" className="size-full object-cover" />
                  ) : (
                    (r.name.trim()[0] ?? "?").toUpperCase()
                  )}
                </span>
                <input
                  value={r.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                  readOnly={!!linked}
                  title={linked ? "Saved character: its name and look come from the Characters page" : undefined}
                  placeholder="Name, e.g. Aloo"
                  maxLength={40}
                  aria-label={`Name of cast member ${i + 1}`}
                  className={cn(inputClass, "py-2", linked && "text-zinc-300")}
                />
                <button type="button" onClick={() => remove(i)} className={cn(buttonClass.ghost, "px-2 sm:order-last")} aria-label={`Remove ${r.name || "cast member"}`}>
                  <X className="size-4" />
                </button>
                <select
                  style={selectStyle}
                  value={r.role}
                  onChange={(e) => update(i, { role: e.target.value as CastRow["role"] })}
                  aria-label={`Part of ${r.name || "cast member"}`}
                  className={cn(inputClass, "col-span-2 py-2 sm:col-span-1")}
                >
                  {CAST_ROLES.map((role) => (
                    <option key={role.value} value={role.value} title={role.hint}>
                      {role.label}
                    </option>
                  ))}
                </select>
                <input
                  value={r.about}
                  onChange={(e) => update(i, { about: e.target.value })}
                  placeholder={linked ? "Who they are in this story (optional)" : "Who they are, e.g. Aloo's greedy wife"}
                  maxLength={200}
                  aria-label={`About ${r.name || "cast member"}`}
                  className={cn(inputClass, "col-span-3 py-2 sm:col-span-1")}
                />
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={addEmpty} disabled={full} className={cn(buttonClass.secondary, "px-3 py-1.5 text-xs")}>
          <Plus className="size-3.5" /> Add a new character
        </button>
        <span className="text-xs text-zinc-500">AI designs the look of new characters. Or add one of yours:</span>
        <Link href="/characters/new" className="ml-auto text-xs text-violet-300 hover:text-violet-200">
          + Create a saved character
        </Link>
      </div>

      {library.length > 0 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
          {library.map((c) => {
            const on = rows.some((r) => r.characterId === c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleSaved(c)}
                aria-pressed={on}
                disabled={!on && full}
                className={cn(
                  "overflow-hidden rounded-lg border text-left transition disabled:opacity-40",
                  on ? "border-violet-500 ring-2 ring-violet-500/40" : "border-white/10 hover:border-white/25",
                )}
              >
                <div className="aspect-square bg-white/[0.03]">
                  {c.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- small thumbnail from our own API
                    <img src={c.imageUrl} alt={c.name} className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-zinc-600">
                      <ImageIcon className="size-4" />
                    </div>
                  )}
                </div>
                <p className="truncate px-1.5 py-1 text-[11px] text-zinc-300">{c.name}</p>
              </button>
            );
          })}
        </div>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
