import Link from "next/link";
import { Clapperboard, ImageIcon, PenLine, Users } from "lucide-react";
import { Logo } from "@/components/ui";

/** The same cat drawn in every art style the studio offers (pictures from public/style-samples). */
const SAMPLES = [
  { file: "3d-animated", label: "3D animated", tilt: "-rotate-6", place: "left-0 top-8" },
  { file: "anime", label: "Anime", tilt: "rotate-2", place: "left-[32%] top-0 z-10" },
  { file: "cartoon", label: "Cartoon", tilt: "rotate-6", place: "right-0 top-10 z-[15]" },
  { file: "clay", label: "Clay", tilt: "-rotate-3", place: "left-[13%] top-[48%] z-20" },
  { file: "realistic", label: "Realistic", tilt: "rotate-3", place: "right-[13%] top-[50%] z-20" },
];

const STEPS = [
  { icon: Users, text: "Pick a cast of your own characters" },
  { icon: PenLine, text: "AI writes the script and dialogue" },
  { icon: ImageIcon, text: "Every scene is drawn in one style" },
  { icon: Clapperboard, text: "Voices, captions and music, then render" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid flex-1 lg:grid-cols-[1.1fr_1fr]">
      {/* Brand side, hidden on small screens */}
      <section className="relative hidden overflow-hidden border-r border-white/10 bg-gradient-to-br from-violet-950/60 via-zinc-950 to-fuchsia-950/40 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div aria-hidden className="pointer-events-none absolute -left-32 -top-32 size-96 rounded-full bg-violet-600/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-40 right-0 size-[28rem] rounded-full bg-fuchsia-600/15 blur-3xl" />

        <Link href="/" className="relative w-fit">
          <Logo />
        </Link>

        <div className="relative mx-auto my-10 h-[19rem] w-full max-w-sm">
          {SAMPLES.map((s) => (
            <figure
              key={s.file}
              className={`absolute w-36 overflow-hidden rounded-2xl border border-white/15 bg-zinc-900 shadow-2xl shadow-black/50 transition duration-300 hover:z-30 hover:scale-105 hover:rotate-0 ${s.tilt} ${s.place}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small static sample */}
              <img src={`/style-samples/${s.file}.jpg`} alt={`The same cat in ${s.label} style`} width={144} height={144} className="aspect-square w-full object-cover" />
              <figcaption className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">{s.label}</figcaption>
            </figure>
          ))}
        </div>

        <div className="relative space-y-6">
          <div>
            <h2 className="text-3xl font-semibold leading-tight text-white">
              From an idea to an
              <span className="bg-gradient-to-r from-violet-300 to-fuchsia-300 bg-clip-text text-transparent"> animated short</span>
            </h2>
            <p className="mt-2 max-w-md text-sm text-zinc-400">One character, the same face in every scene, in the style you like. Made for Shorts, Reels and TikTok.</p>
          </div>
          <ul className="grid max-w-lg gap-2.5 sm:grid-cols-2">
            {STEPS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm text-zinc-300">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-violet-500/15 text-violet-300">
                  <Icon className="size-3.5" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Form side */}
      <section className="relative flex items-center justify-center px-6 py-16">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/3 size-80 -translate-x-1/2 rounded-full bg-violet-600/10 blur-3xl" />
        <div className="relative w-full max-w-sm">
          <Link href="/" className="mb-8 flex justify-center lg:hidden">
            <Logo />
          </Link>
          {children}
        </div>
      </section>
    </main>
  );
}
