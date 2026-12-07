import "server-only";
import { spawn } from "node:child_process";
import { env } from "../env";

/** Runs FFmpeg and resolves when it exits cleanly. Rejects with the end of stderr otherwise. */
export function ffmpeg(args: string[], { cwd, timeoutMs = 10 * 60_000 }: { cwd?: string; timeoutMs?: number } = {}) {
  return new Promise<void>((resolve, reject) => {
    const proc = spawn(env().FFMPEG_PATH, ["-hide_banner", "-nostdin", "-loglevel", "error", "-y", ...args], { cwd, windowsHide: true });
    let stderr = "";
    const timer = setTimeout(() => proc.kill(), timeoutMs);
    proc.stderr.on("data", (c: Buffer) => {
      stderr = (stderr + c.toString()).slice(-4000);
    });
    proc.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`FFmpeg could not start: ${e.message}`));
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg failed (${code ?? "killed"}): ${stderr.trim().split("\n").slice(-3).join(" | ")}`));
    });
  });
}

export type MediaInfo = { duration: number; hasVideo: boolean; hasAudio: boolean; width: number | null; height: number | null };

/** Reads duration and streams of a media file with ffprobe. */
export function probe(file: string): Promise<MediaInfo> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env().FFPROBE_PATH, ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], { windowsHide: true });
    let out = "";
    const timer = setTimeout(() => proc.kill(), 30_000);
    proc.stdout.on("data", (c: Buffer) => (out += c.toString()));
    proc.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`ffprobe could not start: ${e.message}`));
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error("This file could not be read. Is it a valid video or audio file?"));
      try {
        const data = JSON.parse(out) as {
          format?: { duration?: string };
          streams?: { codec_type?: string; width?: number; height?: number; duration?: string }[];
        };
        const streams = data.streams ?? [];
        const video = streams.find((s) => s.codec_type === "video");
        const duration = Number(data.format?.duration ?? video?.duration ?? 0);
        resolve({
          duration: Number.isFinite(duration) ? duration : 0,
          hasVideo: !!video,
          hasAudio: streams.some((s) => s.codec_type === "audio"),
          width: video?.width ?? null,
          height: video?.height ?? null,
        });
      } catch {
        reject(new Error("ffprobe returned unreadable output."));
      }
    });
  });
}
