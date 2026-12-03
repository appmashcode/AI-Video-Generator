import { isValidObjectId } from "mongoose";
import type { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Character } from "@/lib/models/Character";
import { getSession } from "@/lib/session";
import { loadFile } from "@/lib/storage";

const FILE_NAME = /^[\w-]+\.(jpg|png|webp)$/;
const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

// Serves a character image only to the user who owns the character.
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/characters/[id]/images/[file]">) {
  const { id, file } = await ctx.params;
  if (!isValidObjectId(id) || !FILE_NAME.test(file)) return new Response("Not found", { status: 404 });

  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  await connectDB();
  const owns = await Character.exists({
    _id: id,
    userId: session.userId,
    $or: [{ "images.file": file }, { "sheet.file": file }, { "expressions.file": file }],
  });
  if (!owns) return new Response("Not found", { status: 404 });

  const data = await loadFile(`characters/${id}/${file}`);
  if (!data) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": TYPES[file.split(".").pop()!] ?? "application/octet-stream",
      // File names never change, so the browser can keep them.
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
