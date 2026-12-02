import { isValidObjectId } from "mongoose";
import type { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Project } from "@/lib/models/Project";
import { STALE_RENDER_MS } from "@/lib/render/render";
import { getSession } from "@/lib/session";

/** Render progress for the project page to poll. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/projects/[id]/render">) {
  const { id } = await ctx.params;
  if (!isValidObjectId(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });

  await connectDB();
  const project = await Project.findOne({ _id: id, userId: session.userId }, { render: 1 }).lean();
  if (!project) return Response.json({ error: "Not found" }, { status: 404 });

  const r = project.render;
  const stale = r?.status === "running" && r.startedAt && Date.now() - new Date(r.startedAt).getTime() > STALE_RENDER_MS;
  return Response.json(
    {
      status: stale ? "failed" : (r?.status ?? "idle"),
      step: stale ? "Failed" : (r?.step ?? ""),
      progress: r?.progress ?? 0,
      error: stale ? "The render stopped (the server may have restarted). Please render again." : (r?.error ?? null),
      videoUrl: r?.file ? `/api/projects/${id}/media/renders/${r.file}` : null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
