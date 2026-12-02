import Link from "next/link";
import { Clapperboard, Mic, Scissors, Sparkles, UserRound, Wand2 } from "lucide-react";
import { buttonClass, Card, Logo } from "@/components/ui";

const features = [
  { icon: Wand2, title: "AI script", text: "Pick a genre (funny, romantic, action...) and AI writes the script, scenes and dialogues." },
  { icon: UserRound, title: "Your characters", text: "Design an original character once and keep the same look in every video." },
  { icon: Clapperboard, title: "Scene prompts", text: "Ready-made image and video prompts for every scene, so clips match the story." },
  { icon: Mic, title: "Voice to video", text: "Upload your voice and get a video with auto captions." },
  { icon: Sparkles, title: "Auto assemble", text: "Clips, voice, captions and music joined into one HD video." },
  { icon: Scissors, title: "Editor", text: "Trim, split, edit captions and export, like a mini CapCut." },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
      <nav className="flex items-center justify-between">
        <Logo />
        <div className="flex gap-2">
          <Link href="/login" className={buttonClass.ghost}>
            Log in
          </Link>
          <Link href="/signup" className={buttonClass.primary}>
            Get started
          </Link>
        </div>
      </nav>

      <section className="py-24 text-center">
        <p className="mb-4 inline-block rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs text-violet-300">
          AI character shorts for YouTube, Reels and TikTok
        </p>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-6xl">
          From idea to{" "}
          <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
            viral video
          </span>
          , all in one place
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-zinc-400">
          Script, characters, scenes, voice and captions. Make AI short videos without juggling ten tools.
        </p>
        <div className="mt-10 flex justify-center gap-3">
          <Link href="/signup" className={buttonClass.primary}>
            Create free account
          </Link>
          <Link href="/login" className={buttonClass.secondary}>
            I have an account
          </Link>
        </div>
      </section>

      <section className="grid gap-4 pb-16 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(({ icon: Icon, title, text }) => (
          <Card key={title}>
            <Icon className="mb-3 size-5 text-violet-400" />
            <h2 className="font-medium text-white">{title}</h2>
            <p className="mt-1 text-sm text-zinc-400">{text}</p>
          </Card>
        ))}
      </section>
    </main>
  );
}
