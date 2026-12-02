import { createReadStream } from "node:fs";
import { open, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { isValidObjectId } from "mongoose";
import type { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Project } from "@/lib/models/Project";
import { getSession } from "@/lib/session";

const KINDS = new Set(["clips", "voice", "recording", "music", "renders"]);
const FILE_NAME = /^[\w-]+\.[a-z0-9]{2,5}$/i;
/** Largest piece sent for one range request; players simply ask for the next piece. */
const MAX_CHUNK = 4 * 1024 * 1024;
const TYPES: Record<string, string> = {
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".mkv": "video/x-matroska",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".aac": "audio/aac", ".ogg": "audio/ogg", ".flac": "audio/flac",
};

/** The file must be one this project actually points at, so nobody can read other files by name. */
function belongs(project: Record<string, unknown>, kind: string, file: string) {
  const p = project as {
    script?: { scenes?: { clipFile?: string | null; voiceFile?: string | null }[] } | null;
    voice?: { recordingFile?: string | null };
    finish?: { musicFile?: string | null };
    render?: { file?: string | null };
  };
  if (kind === "clips") return !!p.script?.scenes?.some((s) => s.clipFile === file);
  if (kind === "voice") return !!p.script?.scenes?.some((s) => s.voiceFile === file);
  if (kind === "recording") return p.voice?.recordingFile === file;
  if (kind === "music") return p.finish?.musicFile === file;
  return p.render?.file === file;
}

/**
 * Streams project media to its owner, with HTTP range support so video and audio players can seek.
 * ?download=1 saves it as a file.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/projects/[id]/media/[kind]/[file]">) {
  const { id, kind, file } = await ctx.params;
  if (!isValidObjectId(id) || !KINDS.has(kind) || !FILE_NAME.test(file)) return new Response("Not found", { status: 404 });

  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });
  await connectDB();
  const project = await Project.findOne({ _id: id, userId: session.userId }, { script: 1, voice: 1, finish: 1, render: 1, title: 1 }).lean();
  if (!project || !belongs(project as unknown as Record<string, unknown>, kind, file)) return new Response("Not found", { status: 404 });

  const full = path.join(process.cwd(), "storage", "projects", id, kind, file);
  let size: number;
  try {
    size = (await stat(full)).size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const headers: Record<string, string> = {
    "content-type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=31536000, immutable",
  };
  if (req.nextUrl.searchParams.get("download")) {
    const safeTitle = (project.title ?? "video").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "video";
    headers["content-disposition"] = `attachment; filename="${safeTitle}${path.extname(file)}"`;
  }

  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range) {
    let start = range[1] ? Number(range[1]) : 0;
    let end = range[2] ? Number(range[2]) : size - 1;
    if (!range[1] && range[2]) {
      start = Math.max(0, size - Number(range[2])); // suffix range: last N bytes
      end = size - 1;
    }
    if (start >= size || start > end) {
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    }
    end = Math.min(end, size - 1, start + MAX_CHUNK - 1);
    // A complete buffer (not a stream) gets a real Content-Length, which video players expect on 206 replies.
    const length = end - start + 1;
    const chunk = Buffer.alloc(length);
    const handle = await open(full, "r");
    try {
      await handle.read(chunk, 0, length, start);
    } finally {
      await handle.close();
    }
    return new Response(new Uint8Array(chunk), {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(length) },
    });
  }
  const stream = Readable.toWeb(createReadStream(full)) as ReadableStream;
  return new Response(stream, { headers: { ...headers, "content-length": String(size) } });
}
