import { VOICES } from "../constants";

/**
 * Picks a fitting voice for each character from who they are (used on the server and in the cast editor,
 * so the voice the editor shows is the one that is used). Pure: no database, no AI.
 */

type Kind = "female" | "light" | "male";

const FEMALE_WORDS = /\b(woman|girl|lady|female|mother|mom|aunty|auntie|grandmother|wife|sister|daughter|queen|princess|she|her|heroine)\b/gi;
const MALE_WORDS = /\b(man|boy|male|husband|father|dad|uncle|grandfather|brother|son|king|prince|he|his|him|himself)\b/gi;
const LIGHT_WORDS = /\b(cat|kitten|puppy|parrot|bird|monkey|rabbit|bunny|mouse|duck|chick|chicken|robot|baby|kid|child|little boy|toddler|tiny|squirrel)\b/i;

export function kindOf(text: string | undefined): Kind {
  if (!text) return "male";
  // "Aloo's greedy wife" is female, but "a potato who obeys his wife" is male: count the words about
  // the character (pronouns win over a mention of someone else's wife).
  const female = text.match(FEMALE_WORDS)?.length ?? 0;
  const male = text.match(MALE_WORDS)?.length ?? 0;
  if (female > male) return "female";
  // Small animals, kids and robots sound light; big ones (a lion boss) keep a grown-up voice.
  if (LIGHT_WORDS.test(text)) return "light";
  return "male";
}

/** Words in the part or description that call for a particular character voice, checked in order. */
const PREFERRED: [RegExp, string][] = [
  [/\b(villain|thief|chor|sneaky|crook|robber|scheming|daku|evil)\b/i, "villain"],
  [/\b(boss|don|gangster|richest|rich|king|dabang|tycoon|seth|millionaire|billionaire)\b/i, "boss"],
  [/\b(comedian|comic|funny|goofy|joker|sidekick|crazy|silly)\b/i, "comic"],
  [/\b(grandmother|grandma|dadi|nani|old woman)\b/i, "dadi"],
  [/\b(old|grandfather|grandpa|uncle|chacha|grumpy|elder)\b/i, "uncle"],
  [/\b(announcer|anchor|news|reporter|host)\b/i, "anchor"],
  [/\b(wife|taunt\w*|greedy|bossy|nagging|sarcastic)\b/i, "taunting-wife"],
  [/\b(aunty|auntie|gossip|neighbou?r)\b/i, "aunty"],
  [/\b(heroine|sweet|kind|lovely)\b/i, "heroine"],
  [/\bhero\b/i, "hero"],
  [/\b(girl|daughter)\b/i, "little-girl"],
  [/\b(mouse|chick|parrot|bird|kitten|tiny|critter|squirrel)\b/i, "critter"],
  [/\b(kid|child|boy|naughty|baby)\b/i, "kid"],
];

// Who gets which voice when nothing in the text asks for one: character voices first, then plain ones.
const POOLS: Record<Kind, string[]> = {
  male: ["hero", "comic", "boss", "villain", "Fenrir", "Orus", "Algenib", "uncle", "anchor"],
  female: ["heroine", "taunting-wife", "aunty", "Kore", "Leda", "Aoede", "Zephyr", "dadi"],
  light: ["kid", "critter", "little-girl", "Puck"],
};
const kindOfVoice = new Map<string, string>(VOICES.map((v) => [v.value, v.kind]));

/** Words a part implies about how someone sounds (a mother is a woman, a henchman goofy...). */
const ROLE_WORDS: Record<string, string> = {
  heroine: "woman",
  mother: "woman",
  wife: "woman",
  father: "man",
  husband: "man",
  child: "kid",
  grandparent: "old",
  "in-law": "bossy",
  henchman: "goofy",
  trickster: "sneaky",
  servant: "silly",
  police: "hero",
};

/** What the cast editor knows about a part, as text the picker reads. */
export function castText(r: { role?: string | null; about?: string | null }) {
  return [ROLE_WORDS[r.role ?? ""] ?? "", r.role ?? "", r.about ?? ""].filter(Boolean).join(" ");
}

/**
 * One voice per member, in order. A member's own voice (`fixed`) is kept; the others get a fitting
 * voice that nobody else has while there are voices left. The Narrator always gets the calm narrator.
 */
export function pickVoices(members: { text: string; fixed?: string | null; narrator?: boolean }[]): string[] {
  const taken = new Set(members.map((m) => m.fixed).filter((v): v is string => !!v));
  return members.map((m) => {
    if (m.fixed) return m.fixed;
    if (m.narrator) return "Charon";
    const kind = kindOf(m.text);
    const preferred = PREFERRED.find(([re, voice]) => kindOfVoice.get(voice) === kind && !taken.has(voice) && re.test(m.text))?.[1];
    const pool = POOLS[kind];
    const voice = preferred ?? pool.find((v) => !taken.has(v)) ?? pool[taken.size % pool.length];
    taken.add(voice);
    return voice;
  });
}
