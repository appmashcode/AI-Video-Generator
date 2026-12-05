"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Clock, Search, SearchX, UserRound, Volume2, X } from "lucide-react";
import { TimeAgo } from "@/components/time-ago";
import { Badge, buttonClass, cn, inputClass, selectStyle } from "@/components/ui";
import { CHARACTER_STYLES, CHARACTER_TYPES, labelOf, voiceName } from "@/lib/constants";

/** What the library shows of a character (and searches in). */
export type CharacterItem = {
  id: string;
  name: string;
  type: string;
  style: string;
  description: string;
  outfit: string;
  personality: string;
  details: string; // the full look AI wrote (species, colours, clothes), so "orange cat" finds a character
  voice: string | null;
  coverUrl: string | null;
  hasMaster: boolean;
  updatedAt: string;
};

const SORTS = [
  { value: "updated", label: "Recently changed" },
  { value: "name", label: "Name A–Z" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

const haystack = (c: CharacterItem) =>
  [c.name, c.description, c.outfit, c.personality, c.details, labelOf(CHARACTER_TYPES, c.type), labelOf(CHARACTER_STYLES, c.style), c.voice ? voiceName(c.voice) : ""]
    .join(" ")
    .toLowerCase();

/** Words that mean the same kind of character, so "cat" also finds a kitten (and Urdu names work too). */
const SAME = [
  ["cat", "kitten", "kitty", "billi"],
  ["dog", "puppy", "kutta"],
  ["lion", "sher", "sheru"],
  ["man", "boy", "guy", "male", "aadmi", "larka"],
  ["woman", "girl", "lady", "female", "aurat", "larki"],
  ["kid", "child", "baby", "bacha"],
  ["potato", "aloo"],
  ["bird", "parrot", "tota"],
];
// Whole words or plurals only ("cats" -> cat), and nothing for one or two letters.
const variantsOf = (word: string) => (word.length < 3 ? [word] : (SAME.find((group) => group.some((w) => word === w || word === `${w}s`)) ?? [word]));
const matches = (text: string, word: string) => text.includes(word) || variantsOf(word).some((v) => text.includes(v));

/** The character library with search (press "/" to jump to it), a filter by art style and sorting. */
export function CharacterBrowser({ characters }: { characters: CharacterItem[] }) {
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState("all");
  const [sort, setSort] = useState<Sort>("updated");
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        box.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Only the styles the creator has used, with how many characters each.
  const styles = useMemo(
    () =>
      CHARACTER_STYLES.map((s) => ({ value: s.value, label: s.label, count: characters.filter((c) => c.style === s.value).length })).filter((s) => s.count),
    [characters],
  );

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = characters.filter((c) => (style === "all" || c.style === style) && words.every((w) => matches(haystack(c), w)));
    return [...list].sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()));
  }, [characters, query, style, sort]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
          <input
            ref={box}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Search by name, description, outfit, voice..."
            aria-label="Search characters"
            className={cn(inputClass, "pl-9 pr-16")}
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-white" aria-label="Clear search">
              <X className="size-4" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-white/10 px-1.5 text-[11px] text-zinc-500">/</kbd>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          {styles.length > 1 && (
            <div className="flex flex-wrap rounded-lg border border-white/10 bg-white/[0.03] p-1" role="group" aria-label="Art style">
              {[{ value: "all", label: "All", count: characters.length }, ...styles].map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStyle(s.value)}
                  aria-pressed={style === s.value}
                  className={cn("rounded-md px-3 py-1.5 text-sm transition", style === s.value ? "bg-violet-500/20 text-violet-100" : "text-zinc-400 hover:text-zinc-200")}
                >
                  {s.label} <span className="text-xs text-zinc-500">{s.count}</span>
                </button>
              ))}
            </div>
          )}
          <div className="w-44 shrink-0">
            <select style={selectStyle} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort characters" className={cn(inputClass, "py-2")}>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {(query || style !== "all") && (
        <p className="text-sm text-zinc-500">
          {shown.length} of {characters.length} character{characters.length === 1 ? "" : "s"}
          {query && (
            <>
              {" "}
              matching <span className="text-zinc-300">&ldquo;{query}&rdquo;</span>
            </>
          )}
        </p>
      )}

      {shown.length ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((c) => (
            <Link
              key={c.id}
              href={`/characters/${c.id}`}
              className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition hover:-translate-y-0.5 hover:border-violet-500/40 hover:shadow-lg hover:shadow-violet-950/40"
            >
              <div className="relative aspect-square overflow-hidden bg-white/5">
                {c.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- picture from our own API
                  <img src={c.coverUrl} alt={c.name} loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-105" />
                ) : (
                  <div className="flex size-full items-center justify-center text-zinc-600">
                    <UserRound className="size-8" />
                  </div>
                )}
                {!c.hasMaster && (
                  <span className="absolute left-2 top-2 rounded-full bg-black/60 backdrop-blur">
                    <Badge tone="amber">Pick a look</Badge>
                  </span>
                )}
              </div>
              <div className="space-y-2 p-3">
                <p className="truncate font-medium text-white group-hover:text-violet-200">{c.name}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge>{labelOf(CHARACTER_STYLES, c.style)}</Badge>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
                  <span className="flex min-w-0 items-center gap-1" title={c.voice ? `Voice: ${voiceName(c.voice)}` : "Voice picked automatically"}>
                    <Volume2 className="size-3.5 shrink-0" />
                    <span className="truncate">{c.voice ? voiceName(c.voice) : "Auto voice"}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Clock className="size-3.5" /> <TimeAgo iso={c.updatedAt} />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 py-14 text-center">
          <SearchX className="mb-3 size-8 text-zinc-600" />
          <p className="text-zinc-300">No character matches{query ? ` "${query}"` : " this style"}</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setStyle("all");
            }}
            className={cn(buttonClass.secondary, "mt-4")}
          >
            Show all characters
          </button>
        </div>
      )}
    </div>
  );
}
