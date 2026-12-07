import { readFile } from "node:fs/promises";
import { soundFile } from "@/lib/sfx/library";
import { isSoundId } from "@/lib/sfx/sounds";
import { getSession } from "@/lib/session";

// Plays a sound effect in the browser (scene editor, preview). Made and cached on first use.
export async function GET(_req: Request, ctx: RouteContext<"/api/sfx/[sound]">) {
  const { sound } = await ctx.params;
  if (!isSoundId(sound)) return new Response("Not found", { status: 404 });
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  try {
    const data = await readFile(await soundFile(sound));
    return new Response(new Uint8Array(data), {
      headers: { "content-type": "audio/mp4", "content-length": String(data.length), "cache-control": "private, max-age=86400" },
    });
  } catch (error) {
    console.error("[sfx]", error instanceof Error ? error.message : error);
    return new Response("This sound could not be made.", { status: 500 });
  }
}
