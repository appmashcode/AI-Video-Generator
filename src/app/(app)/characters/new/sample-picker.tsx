"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Link2, Loader2, RefreshCw, X } from "lucide-react";
import { buttonClass, cn, inputClass } from "@/components/ui";
import type { SampleReading } from "@/lib/characters/sample";
import { analyzeSample } from "../actions";

const MAX_FILE = 15 * 1024 * 1024;
const SIZE = 1024;

/** Shrinks a picture in the browser to a JPEG data URL (the server action body is limited to 1 MB). */
async function shrink(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/**
 * "Start from a sample": upload, paste or link a picture. AI reads the character in it and fills the
 * form; the picture goes along with the form so the looks are drawn from it.
 */
export function SamplePicker({ onRead }: { onRead: (fields: SampleReading) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [sample, setSample] = useState<string | null>(null);
  const [known, setKnown] = useState(false);
  const [link, setLink] = useState("");
  const [hint, setHint] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [reading, startReading] = useTransition();
  const [dragging, setDragging] = useState(false);

  const read = (input: { image?: string; link?: string }) =>
    startReading(async () => {
      setError(null);
      const r = await analyzeSample({ ...input, hint });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setSample(r.sample);
      setKnown(r.fields.known);
      onRead(r.fields);
    });

  async function takeFile(file: File | null | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setError("Choose a PNG, JPG or WebP picture.");
    if (file.size > MAX_FILE) return setError("The picture is too big (15 MB max).");
    try {
      const image = await shrink(file);
      setSample(image); // show it right away while AI reads it
      read({ image });
    } catch {
      setError("That picture could not be opened.");
    }
  }

  const clear = () => {
    setSample(null);
    setKnown(false);
    setError(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <div
      className={cn(
        "space-y-3 rounded-xl border border-dashed border-violet-500/30 bg-violet-500/[0.04] p-4 transition",
        dragging && "border-violet-400 bg-violet-500/15",
      )}
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault(); // allow dropping a picture here
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        const file = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
        if (!file) return;
        e.preventDefault();
        setDragging(false);
        void takeFile(file);
      }}
      onPaste={(e) => {
        const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
        if (file) {
          e.preventDefault();
          void takeFile(file);
        }
      }}
    >
      <div>
        <p className="text-sm font-medium text-zinc-200">Start from a sample (optional)</p>
        <p className="text-xs text-zinc-500">
          Upload, drop, paste or link a picture of the character you want. AI fills the form from it and draws the looks like it.
        </p>
      </div>

      {sample && <input type="hidden" name="sample" value={sample} />}
      {sample && <input type="hidden" name="sampleKnown" value={known ? "1" : "0"} />}

      {sample ? (
        <div className="flex gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL */}
          <img src={sample} alt="Sample character" className="size-28 shrink-0 rounded-lg border border-white/10 object-cover" />
          <div className="min-w-0 flex-1 space-y-2">
            {reading ? (
              <p className="flex items-center gap-2 text-sm text-zinc-300">
                <Loader2 className="size-4 animate-spin text-violet-300" /> AI is reading the character...
              </p>
            ) : known ? (
              <p className="text-sm text-amber-300">
                This looks like a well-known character, so AI wrote a new original design inspired by it. The picture is not copied.
              </p>
            ) : (
              <p className="text-sm text-emerald-300">Form filled from the sample. The 4 looks will be drawn like this picture.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <input
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="More than one character? Say which, e.g. the small kitten"
                className={cn(inputClass, "min-w-0 flex-1 py-1.5 text-xs")}
                maxLength={200}
              />
              <button type="button" disabled={reading} onClick={() => read({ image: sample })} className={cn(buttonClass.secondary, "px-3 py-1.5 text-xs")}>
                <RefreshCw className="size-3.5" /> Read again
              </button>
              <button type="button" disabled={reading} onClick={clear} className={cn(buttonClass.ghost, "px-2 py-1.5 text-xs")} title="Remove the sample">
                <X className="size-3.5" /> Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
          {/* A label around the real file input: opens the file picker in every browser, even before the page's scripts load. */}
          <label className={cn(buttonClass.secondary, "cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400", reading && "pointer-events-none opacity-60")}>
            <ImagePlus className="size-4 text-violet-300" /> Upload picture
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => void takeFile(e.target.files?.[0])}
            />
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (link.trim()) read({ link });
                }
              }}
              placeholder="or paste a link to a picture"
              className={cn(inputClass, "min-w-0 flex-1")}
              aria-label="Link to a sample picture"
            />
            <button type="button" disabled={reading || !link.trim()} onClick={() => read({ link })} className={buttonClass.secondary}>
              {reading ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
              {reading ? "Reading..." : "Use link"}
            </button>
          </div>
          <input
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            placeholder="Which character, if the picture has more than one (optional)"
            className={cn(inputClass, "sm:col-span-2 py-2 text-xs")}
            maxLength={200}
          />
        </div>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
