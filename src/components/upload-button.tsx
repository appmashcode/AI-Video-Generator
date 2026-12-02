"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { buttonClass, cn } from "@/components/ui";

/**
 * Uploads one file to a route handler with a progress bar, then refreshes the page.
 * Uses XMLHttpRequest because fetch() has no upload progress.
 */
export function UploadButton({
  url,
  accept,
  label,
  maxBytes,
  className,
  variant = "secondary",
}: {
  url: string;
  accept: string;
  label: string;
  maxBytes: number;
  className?: string;
  variant?: "primary" | "secondary";
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  function upload(file: File) {
    setError(null);
    if (file.size > maxBytes) {
      setError(`Too big (max ${Math.round(maxBytes / 1024 / 1024)} MB).`);
      return;
    }
    const form = new FormData();
    form.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      setProgress(null);
      let body: { error?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) router.refresh();
      else setError(body.error ?? `Upload failed (${xhr.status}).`);
    };
    xhr.onerror = () => {
      setProgress(null);
      setError("Upload failed. Check your connection.");
    };
    setProgress(0);
    xhr.send(form);
  }

  const busy = progress !== null;
  return (
    <div className={cn("space-y-1.5", className)}>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className={cn(buttonClass[variant], "w-full px-2 py-2 text-xs")}
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
        {busy ? (progress! < 100 ? `Uploading ${progress}%` : "Checking...") : label}
      </button>
      {busy && (
        <div className="h-1 overflow-hidden rounded bg-white/10">
          <div className="h-full bg-violet-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
