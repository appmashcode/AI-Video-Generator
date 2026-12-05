"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImageIcon, Link2, Loader2, Plus, Sparkles, Volume2, X } from "lucide-react";
import { buttonClass, cn, inputClass, selectStyle } from "@/components/ui";
import type { CastRow } from "@/lib/cast";
import { CAST_ROLE_GROUPS, CAST_ROLES, MAX_PROJECT_CHARACTERS, voiceName } from "@/lib/constants";
import { castText, pickVoices } from "@/lib/voice/auto-voice";
import { VoicePreviewButton } from "@/components/voice-preview-button";
import { VoiceOptions } from "@/components/voice-select";
import { describeCastMember, suggestCast } from "../suggest-actions";

export type PickableCharacter = { id: string; name: string; imageUrl: string | null; voice?: string | null };
export type StoryContext = { genre: string; language: string; title?: string; idea?: string };

/**
 * The story's cast: up to 8 characters, each with a name, a part (hero, villain...) and one line about
 * them. A saved character can be attached to a part: it plays that part with its own face and outfit
 * (under the part's name). A part with nothing attached gets a look that AI designs. Each part has a
 * voice to pick and listen to ("Auto" picks one that fits the part). Sends the cast as JSON in a hidden
 * field named "cast".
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
  const [openAt, setOpenAt] = useState<number | null>(null); // the row whose character picker is open
  const [describing, setDescribing] = useState<number | null>(null); // the row AI is writing about
  const [rowError, setRowError] = useState<{ at: number; message: string } | null>(null);
  const router = useRouter();
  const full = rows.length >= MAX_PROJECT_CHARACTERS;
  const byId = new Map(library.map((c) => [c.id, c]));

  const update = (i: number, patch: Partial<CastRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  // For updates that finish later (AI replies): always start from the newest rows.
  const latest = useRef(rows);
  useEffect(() => {
    latest.current = rows;
  }, [rows]);
  const remove = (i: number) => {
    setOpenAt(null);
    onChange(rows.filter((_, j) => j !== i));
  };

  // A character made in another tab shows up here when the creator comes back (the form keeps its state).
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [router]);
  useEffect(() => {
    if (openAt === null) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpenAt(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [openAt]);
  const addEmpty = () => !full && onChange([...rows, { name: "", role: rows.length ? "side" : "hero", about: "", characterId: null, voice: null }]);

  // The voice each part will speak with: its own pick, else the attached character's voice, else one that
  // fits the part (the server picks the same way).
  const voices = pickVoices(rows.map((r) => ({ text: castText(r), fixed: r.voice ?? (r.characterId ? byId.get(r.characterId)?.voice : null) })));
  const language = story().language;

  // AI writes the line about one member from their part and the rest of the cast, and suggests a voice.
  const describe = async (i: number) => {
    const r = rows[i];
    setRowError(null);
    if (!r.name.trim()) return setRowError({ at: i, message: "Give the character a name first." });
    setDescribing(i);
    const res = await describeCastMember({ ...story(), member: { name: r.name, role: r.role, about: r.about, characterId: r.characterId }, others: rows.filter((_, j) => j !== i) });
    setDescribing(null);
    if (!res.ok) return setRowError({ at: i, message: res.error });
    // The rows may have changed while the AI was writing: update this member (by name) in the newest rows.
    onChange(latest.current.map((x) => (x.name === r.name ? { ...x, about: res.data.about, voice: x.voice ?? res.data.voice } : x)));
  };
  // A saved character plays one part: attaching it here takes it off any other part.
  const attach = (i: number, c: PickableCharacter) => {
    onChange(
      rows.map((r, j) =>
        j === i ? { ...r, characterId: c.id, name: r.name.trim() ? r.name : c.name } : r.characterId === c.id ? { ...r, characterId: null } : r,
      ),
    );
    setOpenAt(null);
  };
  // The picture grid under the cast: a free character joins as a new part; one already playing a part
  // is detached (its row is removed only when it was just that character, unchanged).
  const toggleSaved = (c: PickableCharacter) => {
    const at = rows.findIndex((r) => r.characterId === c.id);
    if (at >= 0) return rows[at].name === c.name && !rows[at].about.trim() ? remove(at) : update(at, { characterId: null });
    if (full) return;
    onChange([...rows, { name: c.name, role: rows.length ? "side" : "hero", about: "", characterId: c.id, voice: null }]);
  };
  const createHref = (r: CastRow) => {
    const q = new URLSearchParams();
    if (r.name.trim()) q.set("name", r.name.trim());
    if (r.about.trim()) q.set("about", r.about.trim());
    return `/characters/new${q.size ? `?${q}` : ""}`;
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
          if (!same.voice) same.voice = s.voice;
        } else if (next.length < MAX_PROJECT_CHARACTERS) next.push({ name: s.name, role: s.role, about: s.about, characterId: null, voice: s.voice });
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
            const label = r.name.trim() || "this part";
            return (
              <li key={i} className={cn("rounded-lg border p-2 transition", openAt === i ? "border-violet-500/50 bg-violet-500/[0.04]" : "border-white/10 bg-white/[0.03]")}>
                <div className="grid grid-cols-[3rem_1fr_auto] items-center gap-2 lg:grid-cols-[3rem_7.5rem_8rem_1fr_15rem_auto]">
                  <button
                    type="button"
                    onClick={() => setOpenAt(openAt === i ? null : i)}
                    title={linked ? `Played by your saved character ${linked.name}. Click to change.` : "Attach one of your saved characters"}
                    aria-label={linked ? `${label} is played by ${linked.name}. Change character` : `Attach a saved character to ${label}`}
                    aria-expanded={openAt === i}
                    className={cn(
                      "relative flex size-12 items-center justify-center rounded-full text-sm font-semibold transition",
                      linked ? "ring-2 ring-violet-500" : "border border-dashed border-white/25 bg-white/[0.03] text-zinc-400 hover:border-violet-400 hover:text-violet-200",
                    )}
                  >
                    {linked ? (
                      linked.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- small thumbnail from our own API
                        <img src={linked.imageUrl} alt="" className="size-full rounded-full object-cover" />
                      ) : (
                        <span className="flex size-full items-center justify-center rounded-full bg-violet-500/15 text-violet-200">{linked.name[0]?.toUpperCase()}</span>
                      )
                    ) : (
                      (r.name.trim()[0] ?? "?").toUpperCase()
                    )}
                    <span
                      className={cn(
                        "absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-zinc-900",
                        linked ? "bg-violet-500 text-white" : "bg-zinc-700 text-zinc-200",
                      )}
                    >
                      {linked ? <Link2 className="size-3" /> : <Plus className="size-3" />}
                    </span>
                  </button>
                  <input
                    value={r.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                    placeholder="Name, e.g. Aloo"
                    maxLength={40}
                    aria-label={`Name of cast member ${i + 1}`}
                    className={cn(inputClass, "py-2")}
                  />
                  <button type="button" onClick={() => remove(i)} className={cn(buttonClass.ghost, "px-2 lg:order-last")} aria-label={`Remove ${r.name || "cast member"}`}>
                    <X className="size-4" />
                  </button>
                  <select
                    style={selectStyle}
                    value={r.role}
                    onChange={(e) => update(i, { role: e.target.value as CastRow["role"] })}
                    aria-label={`Part of ${r.name || "cast member"}`}
                    className={cn(inputClass, "col-span-2 py-2 lg:col-span-1")}
                  >
                    {CAST_ROLE_GROUPS.map((group) => (
                      <optgroup key={group} label={group}>
                        {CAST_ROLES.filter((role) => role.group === group).map((role) => (
                          <option key={role.value} value={role.value} title={role.hint}>
                            {role.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <div className="relative col-span-3 lg:col-span-1">
                    <input
                      value={r.about}
                      onChange={(e) => update(i, { about: e.target.value })}
                      placeholder="Who they are, e.g. Aloo's greedy wife"
                      maxLength={200}
                      aria-label={`About ${r.name || "cast member"}`}
                      className={cn(inputClass, "py-2 pr-10")}
                    />
                    <button
                      type="button"
                      onClick={() => describe(i)}
                      disabled={describing !== null}
                      title={`${r.about.trim() ? "Rewrite" : "Write"} with AI for the ${CAST_ROLES.find((x) => x.value === r.role)?.label ?? "part"}`}
                      aria-label={`Write who ${label} is with AI`}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-violet-300 transition hover:bg-violet-500/15 hover:text-violet-100 disabled:opacity-50"
                    >
                      {describing === i ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                    </button>
                  </div>
                  <div className="col-span-3 flex items-center gap-1.5 lg:col-span-1">
                    <Volume2 className="size-4 shrink-0 text-zinc-500 lg:hidden" />
                    <select
                      style={selectStyle}
                      value={r.voice ?? ""}
                      onChange={(e) => update(i, { voice: e.target.value || null })}
                      aria-label={`Voice of ${label}`}
                      title={`Voice: ${voiceName(voices[i])}`}
                      className={cn(inputClass, "min-w-0 py-2")}
                    >
                      <option value="">Auto: {voiceName(voices[i])}</option>
                      <VoiceOptions />
                    </select>
                    <VoicePreviewButton key={`${voices[i]}-${language}`} voice={voices[i]} language={language} compact className="py-2" />
                  </div>
                </div>
                {rowError?.at === i && <p className="mt-1.5 pl-1 text-xs text-red-300 lg:pl-14">{rowError.message}</p>}

                {/* Which character plays this part */}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-1 text-xs lg:pl-14">
                  {linked ? (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-violet-200">
                        <Link2 className="size-3" /> Played by {linked.name}
                      </span>
                      <span className="text-zinc-500">
                        Same face and outfit in every scene
                        {r.name.trim() && linked.name.toLowerCase() !== r.name.trim().toLowerCase() ? `, called ${r.name.trim()} in the story` : ""}.
                      </span>
                      <button type="button" onClick={() => setOpenAt(i)} className="text-violet-300 hover:text-violet-200">
                        Change
                      </button>
                      <button type="button" onClick={() => update(i, { characterId: null })} className="text-zinc-400 hover:text-zinc-200">
                        Detach
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-zinc-400">
                        <Sparkles className="size-3" /> No character attached
                      </span>
                      <span className="text-zinc-500">AI designs a look from the script.</span>
                      {library.length > 0 && (
                        <button type="button" onClick={() => setOpenAt(i)} className="text-violet-300 hover:text-violet-200">
                          Attach a saved character
                        </button>
                      )}
                      <a href={createHref(r)} target="_blank" rel="noopener" className="text-violet-300 hover:text-violet-200">
                        Create one for {label}
                      </a>
                    </>
                  )}
                </div>

                {openAt === i && (
                  <div className="mt-3 rounded-lg border border-violet-500/30 bg-zinc-950/60 p-4">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-base font-semibold text-white">Who plays {label}?</p>
                        <p className="mt-0.5 text-sm text-zinc-400">
                          Pick a saved character. It keeps its face and outfit in every scene{r.name.trim() ? ` and is called ${r.name.trim()} in the story` : ""}.
                        </p>
                      </div>
                      <button type="button" onClick={() => setOpenAt(null)} className={cn(buttonClass.ghost, "px-2 py-1.5")} aria-label="Close">
                        <X className="size-4" />
                      </button>
                    </div>
                    {library.length ? (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                        {library.map((c) => {
                          const here = r.characterId === c.id;
                          const elsewhere = rows.find((x, j) => j !== i && x.characterId === c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => attach(i, c)}
                              aria-pressed={here}
                              className={cn(
                                "overflow-hidden rounded-xl border bg-white/[0.03] text-left transition",
                                here ? "border-violet-500 ring-2 ring-violet-500/50" : "border-white/10 hover:border-violet-400/60 hover:bg-white/[0.06]",
                              )}
                            >
                              <Thumb c={c} />
                              <div className="space-y-1.5 p-2.5">
                                <p className="truncate text-sm font-medium text-zinc-100">{c.name}</p>
                                {here ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/20 px-2 py-0.5 text-xs font-medium text-violet-200">
                                    <Link2 className="size-3" /> Plays {label}
                                  </span>
                                ) : elsewhere ? (
                                  <span className="block text-xs leading-snug text-amber-300/90">
                                    Plays {elsewhere.name || "another part"} now.
                                    <br />
                                    <span className="text-zinc-400">Pick to move here.</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-300">Free</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-zinc-400">You have no saved characters yet.</p>
                    )}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                      {linked && (
                        <button
                          type="button"
                          onClick={() => {
                            update(i, { characterId: null });
                            setOpenAt(null);
                          }}
                          className={cn(buttonClass.secondary, "px-3 py-1.5 text-sm")}
                        >
                          <Sparkles className="size-4 text-violet-300" /> No character, AI designs the look
                        </button>
                      )}
                      <a href={createHref(r)} target="_blank" rel="noopener" className={cn(buttonClass.secondary, "ml-auto px-3 py-1.5 text-sm")}>
                        <Plus className="size-4" /> Create a new character for {label}
                      </a>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={addEmpty} disabled={full} className={cn(buttonClass.secondary, "px-3 py-1.5 text-xs")}>
          <Plus className="size-3.5" /> Add a new character
        </button>
        <span className="text-xs text-zinc-500">Click a round picture to attach a saved character to a part, or add one of yours as a new part:</span>
        <Link href="/characters/new" target="_blank" className="ml-auto text-xs text-violet-300 hover:text-violet-200">
          + Create a saved character
        </Link>
      </div>

      {library.length > 0 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
          {library.map((c) => {
            const playing = rows.find((r) => r.characterId === c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleSaved(c)}
                aria-pressed={!!playing}
                disabled={!playing && full}
                title={playing ? `Plays ${playing.name || "a part"}. Click to detach.` : "Add as a new part"}
                className={cn(
                  "overflow-hidden rounded-lg border text-left transition disabled:opacity-40",
                  playing ? "border-violet-500 ring-2 ring-violet-500/40" : "border-white/10 hover:border-white/25",
                )}
              >
                <Thumb c={c} />
                <p className="truncate px-1.5 pt-1 text-[11px] text-zinc-300">{c.name}</p>
                <p className={cn("flex items-center gap-1 truncate px-1.5 pb-1 text-[10px]", playing ? "text-violet-300" : "text-zinc-500")}>
                  {playing ? (
                    <>
                      <Link2 className="size-3 shrink-0" /> {playing.name || "a part"}
                    </>
                  ) : (
                    "Not in the cast"
                  )}
                </p>
              </button>
            );
          })}
        </div>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}

function Thumb({ c }: { c: PickableCharacter }) {
  return (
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
  );
}
