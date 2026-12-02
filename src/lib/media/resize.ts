import "server-only";
import { spawn } from "node:child_process";
import { env } from "../env";

/**
 * Shrinks an image so it fits inside size x size (keeps aspect ratio) and returns a JPEG.
 * Uses FFmpeg through pipes, so no temp files and no extra image library.
 */
export function resizeToJpeg(input: Buffer, size: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const ff = spawn(
      env().FFMPEG_PATH,
      [
        "-hide_banner",
        "-loglevel", "error",
        "-i", "pipe:0",
        "-vf", `scale=${size}:${size}:force_original_aspect_ratio=decrease`,
        "-frames:v", "1",
        "-q:v", "3",
        "-f", "image2pipe",
        "-c:v", "mjpeg",
        "pipe:1",
      ],
      { windowsHide: true },
    );
    const chunks: Buffer[] = [];
    let stderr = "";
    const timer = setTimeout(() => ff.kill(), 20_000);
    ff.stdout.on("data", (c: Buffer) => chunks.push(c));
    ff.stderr.on("data", (c: Buffer) => (stderr += c.toString()));
    ff.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`FFmpeg could not start: ${e.message}`));
    });
    ff.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && chunks.length) resolve(Buffer.concat(chunks));
      else reject(new Error(`FFmpeg resize failed (${code}): ${stderr.slice(0, 200)}`));
    });
    ff.stdin.on("error", () => {}); // ignore EPIPE if FFmpeg exits early; "close" reports the error
    ff.stdin.end(input);
  });
}
