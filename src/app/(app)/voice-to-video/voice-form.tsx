"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FileAudio, Loader2, Mic, UserRound, Wand2 } from "lucide-react";
import { buttonClass, cn, inputClass, Label, selectStyle } from "@/components/ui";
import { ASPECT_RATIOS, CHARACTER_STYLES, LANGUAGES, MAX_AUDIO_BYTES } from "@/lib/constants";
import type { CastMember } from "@/lib/data/project-workspace";

type Phase = { label: string; progress?: number };

// The server works in one request; these messages roughly follow what it is doing.
const SERVER_PHASES = ["Listening to your voice...", "Cutting it into scenes...", "Planning the visuals...", "Drawing the scenes..."];

export function VoiceToVideoForm({ library }: { library: CastMember[] }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [error, setError] = useState<string | null>(null);

  function submit(form: HTMLFormElement) {
    setError(null);
    if (!file) return setError("Choose your voice recording first.");
    if (file.size > MAX_AUDIO_BYTES) return setError(`The file is too big (max ${MAX_AUDIO_BYTES / 1024 / 1024} MB).`);

    const data = new FormData(form);
    data.set("file", file);
    const xhr = new XMLHttpRequest();
    let timer: ReturnType<typeof setInterval> | undefined;
    xhr.open("POST", "/api/voice-to-video");
    xhr.upload.onprogress = (e) => e.lengthComputable && setPhase({ label: "Uploading", progress: Math.round((e.loaded / e.total) * 100) });
    xhr.upload.onload = () => {
      let i = 0;
      setPhase({ label: SERVER_PHASES[0] });
      timer = setInterval(() => {
        i = Math.min(i + 1, SERVER_PHASES.length - 1);
        setPhase({ label: SERVER_PHASES[i] });
      }, 6000);
    };
    xhr.onload = () => {
      clearInterval(timer);
      let body: { projectId?: string; error?: string | null } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && body.projectId) {
        setPhase({ label: "Opening your project..." });
        router.push(`/projects/${body.projectId}${body.error ? `?note=${encodeURIComponent(body.error)}` : ""}`);
      } else {
        setPhase(null);
        setError(body.error ?? `Something went wrong (${xhr.status}).`);
      }
    };
    xhr.onerror = () => {
      clearInterval(timer);
      setPhase(null);
      setError("Upload failed. Check your connection.");
    };
    setPhase({ label: "Uploading", progress: 0 });
    xhr.send(data);
  }

  const busy = phase !== null;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
      className="space-y-6"
    >
      <button
        type="button"
        onClick={() => fileInput.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) setFile(dropped);
        }}
        disabled={busy}
        className={cn(
          "flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition",
          file ? "border-violet-500/50 bg-violet-500/5" : "border-white/15 hover:border-white/30",
        )}
      >
        {file ? <FileAudio className="size-8 text-violet-300" /> : <Mic className="size-8 text-zinc-500" />}
        <span className="font-medium text-white">{file ? file.name : "Choose or drop your voice recording"}</span>
        <span className="text-xs text-zinc-500">
          {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB · click to change` : "mp3, wav, m4a, aac or ogg · up to 3 minutes"}
        </span>
      </button>
      <input ref={fileInput} type="file" accept="audio/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="language">Voice language</Label>
          <select style={selectStyle} id="language" name="language" defaultValue="roman-urdu" className={inputClass}>
            {LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="aspectRatio">Format</Label>
          <select style={selectStyle} id="aspectRatio" name="aspectRatio" defaultValue="9:16" className={inputClass}>
            {ASPECT_RATIOS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <Label htmlFor="title">Title (optional)</Label>
        <input id="title" name="title" maxLength={100} className={inputClass} placeholder="Leave empty and AI picks one from what you say" />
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

      {library.length > 0 && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-300">Characters (optional)</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {library.map((c) => (
              <label
                key={c.id}
                className="cursor-pointer overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] transition has-[:checked]:border-violet-500/70 has-[:checked]:ring-2 has-[:checked]:ring-violet-500/30"
              >
                <input type="checkbox" name="characterIds" value={c.id} className="sr-only" />
                <div className="aspect-square bg-white/5">
                  {c.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <UserRound className="m-auto mt-4 size-6 text-zinc-600" />
                  )}
                </div>
                <p className="truncate px-1.5 py-1 text-center text-[11px] text-zinc-300">{c.name}</p>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-zinc-500">Picked characters appear in the scenes where they fit the words.</p>
        </div>
      )}

      <label className="flex items-start gap-3">
        <input type="checkbox" name="makeImages" defaultChecked className="mt-1 size-4 accent-violet-500" />
        <span>
          <span className="block text-sm font-medium text-white">Draw an image for every scene now</span>
          <span className="block text-xs text-zinc-400">
            One of today&apos;s free images per scene. You can also make them later from the project page.
          </span>
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className={buttonClass.primary}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          {busy ? "Working..." : "Make my video"}
        </button>
        {phase && (
          <span className="text-sm text-zinc-300">
            {phase.label}
            {phase.progress !== undefined && ` ${phase.progress}%`}
          </span>
        )}
        {!busy && <span className="text-sm text-zinc-500">Usually 20 to 90 seconds.</span>}
      </div>
      {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
    </form>
  );
}
