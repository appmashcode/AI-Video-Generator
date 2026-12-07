import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  Clapperboard,
  CloudRain,
  Film,
  ImageIcon,
  Mic,
  PenLine,
  Play,
  Scissors,
  Sparkles,
  UserRound,
  Users,
  Wand2,
  Zap,
} from "lucide-react";
import { buttonClass, cn, Logo } from "@/components/ui";

const STATS = [
  { value: "5", label: "art styles" },
  { value: "22", label: "AI voices" },
  { value: "34", label: "sound effects" },
  { value: "1080p", label: "MP4 export" },
];

const STEPS = [
  { icon: Users, title: "Pick your cast", text: "Your own characters as hero, villain or sidekick. Each keeps one face and one voice." },
  { icon: PenLine, title: "AI writes the script", text: "Hook, twist and payoff, sharp Roman Urdu dialogue, shots and sound effects for every scene." },
  { icon: ImageIcon, title: "Every scene is drawn", text: "Keyframes in one style that follow the story, then talking or moving clips." },
  { icon: Film, title: "Edit and export", text: "Voices, captions, music and sounds mixed into one vertical video, ready to post." },
];

const FEATURES = [
  {
    icon: Wand2,
    title: "Scripts that hold attention",
    text: "A hook in the first two seconds, stakes that rise, a twist that lands. A second AI pass polishes every line.",
    tone: "from-violet-500/20 to-fuchsia-500/5",
    wide: true,
  },
  { icon: UserRound, title: "Same character, every scene", text: "A character sheet and expressions keep the look the same from shot to shot.", tone: "from-sky-500/15 to-transparent" },
  { icon: Mic, title: "Voices that fit the part", text: "A different AI voice for each character, or your own recording with auto captions.", tone: "from-emerald-500/15 to-transparent" },
  {
    icon: AudioLines,
    title: "Sound effects that fit the scene",
    text: "Rain when it rains, thunder as he looks up, a boing when someone falls. Picked for each scene, timed to the action and mixed in.",
    tone: "from-cyan-500/15 to-transparent",
    wide: true,
  },
  {
    icon: Scissors,
    title: "A mini editor built in",
    text: "Reorder and trim scenes, edit captions, add text and transitions, balance the audio and export in 1080p.",
    tone: "from-rose-500/15 to-transparent",
    wide: true,
  },
  { icon: Clapperboard, title: "Talking clips on your PC", text: "Scenes with dialogue can talk for free, right on your own computer.", tone: "from-amber-500/15 to-transparent" },
];

const STYLES = [
  { file: "3d-animated", label: "3D animated" },
  { file: "cartoon", label: "Cartoon" },
  { file: "anime", label: "Anime" },
  { file: "clay", label: "Clay" },
  { file: "realistic", label: "Realistic" },
];

export default function Home() {
  return (
    <main className="relative flex-1 overflow-hidden">
      {/* Background: soft glows and a faint grid that fades out */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 h-[36rem] w-[56rem] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="absolute right-[-10rem] top-[28rem] size-[30rem] rounded-full bg-fuchsia-600/10 blur-[120px]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
      </div>

      <div className="relative mx-auto w-full max-w-6xl px-6">
        <nav className="flex items-center justify-between py-6">
          <Link href="/" aria-label="AI Video Studio home">
            <Logo />
          </Link>
          <div className="hidden items-center gap-1 text-sm text-zinc-400 md:flex">
            <a href="#how" className="rounded-lg px-3 py-2 transition hover:bg-white/5 hover:text-white">
              How it works
            </a>
            <a href="#features" className="rounded-lg px-3 py-2 transition hover:bg-white/5 hover:text-white">
              Features
            </a>
            <a href="#styles" className="rounded-lg px-3 py-2 transition hover:bg-white/5 hover:text-white">
              Styles
            </a>
          </div>
          <Link href="/login" className={cn(buttonClass.secondary, "py-2")}>
            Log in
          </Link>
        </nav>

        {/* Hero */}
        <section className="grid items-center gap-14 pb-20 pt-10 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
          <div className="text-center lg:text-left">
            <p className="inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/10 py-1 pl-1 pr-3 text-xs text-violet-200">
              <span className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-2 py-0.5 font-medium text-white">New</span>
              Sound effects in every scene
            </p>
            <h1 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-6xl">
              Turn one idea into an{" "}
              <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-rose-300 bg-clip-text text-transparent">animated short</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lg text-zinc-400 lg:mx-0">
              Cast your characters, let AI write and draw every scene, then add voices, captions, music and sound. One studio for YouTube Shorts, Reels and
              TikTok.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3 lg:justify-start">
              <Link href="/dashboard" className={cn(buttonClass.primary, "group px-5 py-3 text-base")}>
                Open the studio
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </Link>
              <a href="#how" className={cn(buttonClass.secondary, "px-5 py-3 text-base")}>
                <Play className="size-4" /> See how it works
              </a>
            </div>
            <dl className="mx-auto mt-12 grid max-w-lg grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 lg:mx-0">
              {STATS.map((s) => (
                <div key={s.label} className="border-l border-white/10 pl-3 text-left sm:first:border-l-0 sm:first:pl-0">
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="text-2xl font-semibold text-white">{s.value}</dd>
                  <dd className="text-xs text-zinc-500">{s.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <HeroPreview />
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-8 py-20">
          <SectionTitle kicker="How it works" title="From idea to export in four steps" text="The studio remembers the whole story, so every scene, voice and sound fits the ones around it." />
          <ol className="relative mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div aria-hidden className="absolute left-0 right-0 top-9 hidden h-px bg-gradient-to-r from-transparent via-violet-500/40 to-transparent lg:block" />
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="relative rounded-2xl border border-white/10 bg-zinc-950/60 p-5 backdrop-blur">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-lg shadow-violet-900/40">
                    <Icon className="size-4" />
                  </span>
                  <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">Step {i + 1}</span>
                </div>
                <h3 className="mt-4 font-semibold text-white">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-8 py-20">
          <SectionTitle kicker="Features" title="Everything a short needs, in one place" text="No juggling ten tools: the script, the art, the voices and the edit all live in the same project." />
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text, tone, wide }) => (
              <div
                key={title}
                className={cn(
                  "group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] p-6 transition hover:border-white/20",
                  wide && "md:col-span-2",
                )}
              >
                <div aria-hidden className={cn("absolute inset-0 bg-gradient-to-br opacity-80 transition group-hover:opacity-100", tone)} />
                <div className="relative">
                  <span className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-violet-200">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
                  <p className="mt-1.5 max-w-md text-sm leading-relaxed text-zinc-400">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Styles */}
        <section id="styles" className="scroll-mt-8 py-20">
          <SectionTitle kicker="Art styles" title="One character, any style" text="The same cat, drawn by the studio in each of its five styles. Pick one and every scene follows it." />
          <div className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {STYLES.map((s, i) => (
              <figure
                key={s.file}
                className={cn(
                  "group relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-xl shadow-black/40",
                  i === 4 && "col-span-2 mx-auto w-1/2 sm:col-span-1 sm:w-auto",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- small static sample */}
                <img
                  src={`/style-samples/${s.file}.jpg`}
                  alt={`The same cat in ${s.label} style`}
                  width={240}
                  height={240}
                  loading="lazy"
                  className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-8 text-sm font-medium text-white">
                  {s.label}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Closing call to action */}
        <section className="py-20">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-violet-600/30 via-fuchsia-600/15 to-transparent px-6 py-14 text-center">
            <div aria-hidden className="absolute -right-20 -top-20 size-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
            <Sparkles className="relative mx-auto size-8 text-fuchsia-200" />
            <h2 className="relative mx-auto mt-4 max-w-2xl text-3xl font-bold tracking-tight text-white sm:text-4xl">Your next short is one idea away</h2>
            <p className="relative mx-auto mt-3 max-w-lg text-zinc-300">Write a line about it, pick your cast, and let the studio do the rest.</p>
            <Link href="/dashboard" className={cn(buttonClass.primary, "group relative mt-8 px-6 py-3 text-base")}>
              Start a video
              <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>

        <footer className="flex flex-col items-center justify-between gap-4 border-t border-white/10 py-8 text-sm text-zinc-500 sm:flex-row">
          <Logo className="scale-90" />
          <p>Made for YouTube Shorts, Instagram Reels and TikTok.</p>
        </footer>
      </div>
    </main>
  );
}

function SectionTitle({ kicker, title, text }: { kicker: string; title: string; text: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-medium text-fuchsia-300">{kicker}</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h2>
      <p className="mt-3 text-zinc-400">{text}</p>
    </div>
  );
}

/** A phone showing a finished scene, with the parts that made it floating around it. */
function HeroPreview() {
  return (
    <div className="relative mx-auto h-[30rem] w-full max-w-md sm:h-[34rem]">
      {/* Other styles peeking out behind the phone */}
      {/* eslint-disable-next-line @next/next/no-img-element -- small static sample */}
      <img src="/style-samples/anime.jpg" alt="" width={160} height={160} className="absolute left-2 top-16 w-36 -rotate-12 rounded-2xl border border-white/10 opacity-60 shadow-2xl" />
      {/* eslint-disable-next-line @next/next/no-img-element -- small static sample */}
      <img src="/style-samples/clay.jpg" alt="" width={160} height={160} className="absolute bottom-16 right-0 w-36 rotate-12 rounded-2xl border border-white/10 opacity-60 shadow-2xl" />

      {/* The phone */}
      <div className="absolute left-1/2 top-1/2 w-60 -translate-x-1/2 -translate-y-1/2 rounded-[2.4rem] border border-white/15 bg-zinc-900 p-2 shadow-[0_30px_80px_-20px_rgba(168,85,247,0.55)]">
        <div className="relative aspect-[9/16] overflow-hidden rounded-[1.9rem] bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static sample */}
          <img src="/style-samples/3d-animated.jpg" alt="A scene made in the studio: a cat in 3D animated style" width={240} height={427} className="size-full scale-110 object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/60" />
          {/* Rain, to show the scene's sound */}
          <div aria-hidden className="absolute inset-0 bg-[repeating-linear-gradient(105deg,transparent_0_14px,rgba(255,255,255,0.10)_14px_15px)]" />
          <div className="absolute left-3 right-3 top-3 flex items-center justify-between">
            <span className="rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-fuchsia-200 backdrop-blur">Twist</span>
            <span className="h-1 w-16 overflow-hidden rounded-full bg-white/25">
              <span className="block h-full w-2/3 rounded-full bg-white" />
            </span>
          </div>
          <p className="absolute inset-x-3 bottom-14 text-center text-lg font-extrabold leading-tight text-white [text-shadow:0_2px_0_#000,0_0_8px_rgba(0,0,0,0.8)]">
            Abay yaar, <span className="text-[#FFE100]">barish</span> phir se?
          </p>
          <div className="absolute inset-x-3 bottom-4 flex items-center gap-2 rounded-full bg-black/45 px-2.5 py-1.5 backdrop-blur">
            <Play className="size-3 fill-white text-white" />
            <span className="flex h-5 flex-1 items-center gap-[3px]">
              {[5, 9, 4, 11, 7, 12, 6, 10, 4, 8, 11, 5, 9, 6].map((h, i) => (
                <span key={i} className="w-[3px] rounded-full bg-white/85" style={{ height: `${h * 8}%` }} />
              ))}
            </span>
          </div>
        </div>
      </div>

      {/* Floating parts */}
      <FloatCard className="left-0 top-4 motion-safe:animate-[float_6s_ease-in-out_infinite]">
        <span className="grid size-8 place-items-center rounded-lg bg-violet-500/20 text-violet-200">
          <PenLine className="size-4" />
        </span>
        <span>
          <span className="block text-xs font-semibold text-white">Script ready</span>
          <span className="block text-[11px] text-zinc-400">6 scenes · hook to payoff</span>
        </span>
      </FloatCard>
      <FloatCard className="right-0 top-28 motion-safe:animate-[float_7s_ease-in-out_1s_infinite]">
        <span className="grid size-8 place-items-center rounded-lg bg-cyan-500/20 text-cyan-200">
          <CloudRain className="size-4" />
        </span>
        <span>
          <span className="block text-xs font-semibold text-white">Rain + thunder</span>
          <span className="block text-[11px] text-zinc-400">thunder at 2s</span>
        </span>
      </FloatCard>
      <FloatCard className="bottom-6 left-2 motion-safe:animate-[float_6.5s_ease-in-out_0.5s_infinite]">
        <span className="grid size-8 place-items-center rounded-lg bg-emerald-500/20 text-emerald-200">
          <Mic className="size-4" />
        </span>
        <span>
          <span className="block text-xs font-semibold text-white">Aloo · Desi Hero</span>
          <span className="block text-[11px] text-zinc-400">AI voice in Roman Urdu</span>
        </span>
      </FloatCard>
      <FloatCard className="bottom-2 right-8 motion-safe:animate-[float_8s_ease-in-out_2s_infinite]">
        <span className="grid size-8 place-items-center rounded-lg bg-amber-500/20 text-amber-200">
          <Zap className="size-4" />
        </span>
        <span className="text-xs font-semibold text-white">1080p · 9:16</span>
      </FloatCard>
    </div>
  );
}

function FloatCard({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("absolute z-10 hidden items-center sm:flex gap-2.5 rounded-2xl border border-white/10 bg-zinc-900/80 px-3 py-2.5 shadow-2xl shadow-black/50 backdrop-blur-md", className)}>
      {children}
    </div>
  );
}
