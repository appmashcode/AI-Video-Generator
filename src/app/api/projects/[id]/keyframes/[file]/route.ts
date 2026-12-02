import { isValidObjectId } from "mongoose";
import type { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Project } from "@/lib/models/Project";
import { keyframeKey } from "@/lib/script/keyframes";
import { getSession } from "@/lib/session";
import { loadFile } from "@/lib/storage";

const FILE_NAME = /^[a-f0-9]{24}-\d+\.jpg$/;

// Serves a scene keyframe only to the owner of the project. ?download=1 saves it as a file.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/projects/[id]/keyframes/[file]">) {
  const { id, file } = await ctx.params;
  if (!isValidObjectId(id) || !FILE_NAME.test(file)) return new Response("Not found", { status: 404 });

  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  await connectDB();
  const owns = await Project.exists({ _id: id, userId: session.userId, "script.scenes.keyframeFile": file });
  if (!owns) return new Response("Not found", { status: 404 });

  const data = await loadFile(keyframeKey(id, file));
  if (!data) return new Response("Not found", { status: 404 });

  const headers: Record<string, string> = {
    "content-type": "image/jpeg",
    "cache-control": "private, max-age=31536000, immutable",
  };
  if (req.nextUrl.searchParams.get("download")) {
    headers["content-disposition"] = `attachment; filename="keyframe-${file}"`;
  }
  return new Response(new Uint8Array(data), { headers });
}
