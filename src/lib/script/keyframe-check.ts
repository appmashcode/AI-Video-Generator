import "server-only";
import { textAI } from "../ai/text";
import { resizeToJpeg } from "../media/resize";

/** What the checker needs to know about a shot: the story around it and who and what should be in it. */
export type ShotBrief = {
  logline: string;
  world: string;
  number: number;
  total: number;
  previous: string | null; // the shot before this one
  visual: string;
  place: string;
  characters: { name: string; look: string }[];
  /** An earlier keyframe set in the same place, to see that the room or location matches. */
  samePlaceShot?: Buffer | null;
  /** That place in words. */
  room?: string;
};

/**
 * Looks at a generated keyframe and lists what a viewer would notice is wrong for this point in the story:
 * a missing or wrongly drawn character, an extra main character, the wrong place, something unrelated.
 * Returns no problems when the check itself fails, so a busy text model never blocks a keyframe.
 */
export async function checkKeyframe(image: Buffer, brief: ShotBrief): Promise<string[]> {
  try {
    const small = await resizeToJpeg(image, 512);
    const earlier = brief.samePlaceShot ? await resizeToJpeg(brief.samePlaceShot, 384) : null;
    const raw = await textAI.generate(
      [
        brief.logline && `Story: ${brief.logline}`,
        brief.world && `World of the video: ${brief.world}`,
        `This is shot ${brief.number} of ${brief.total}.`,
        brief.previous && `The shot before it: ${brief.previous}`,
        `This shot should show: ${brief.visual}`,
        brief.place && `Place: ${brief.place}`,
        brief.characters.length
          ? `Characters who must be in it:\n${brief.characters.map((c) => `- ${c.name}: ${c.look}`).join("\n")}`
          : "No named characters are in this shot.",
        earlier && "The second picture is an earlier shot of this video in the same place.",
        brief.room && `The place must look like this (from any camera angle): ${brief.room}`,
      ]
        .filter(Boolean)
        .join("\n"),
      {
        system: `You check AI-drawn first frames of an animated short video, so that every picture fits its moment in the story.
Compare the picture with the shot description and list only problems a viewer would clearly notice:
- a listed character is missing, or drawn as the wrong kind (e.g. a dog instead of a lion, a man instead of a potato);
- an extra main character or animal that the shot does not need;
- the wrong place (e.g. a street instead of a kitchen) or something that breaks the story (an unrelated scene or object);
- a main character seen only from behind, with the face hidden, when the shot does not ask for that;
- when a second picture or a place description is given: a clearly different room or location (other walls, windows, floor material or colour, light or main furniture). A new camera angle is fine, a different room is not;
- readable text or letters.
Ignore small things: exact pose, camera angle, small colour or clothing differences, art quality, background extras the shot allows.
Each problem is one short instruction-like sentence naming what to fix (e.g. "Sheru Bhai must be a lion, not a dog").
Reply with JSON only: {"fits": boolean, "problems": string[]}`,
        json: true,
        timeoutMs: 25_000,
        images: [{ mimeType: "image/jpeg", data: small }, ...(earlier ? [{ mimeType: "image/jpeg", data: earlier }] : [])],
      },
    );
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")) as { fits?: unknown; problems?: unknown };
    const problems = Array.isArray(parsed.problems) ? parsed.problems.filter((p): p is string => typeof p === "string" && !!p.trim()).map((p) => p.trim().slice(0, 160)) : [];
    return parsed.fits === true ? [] : problems.slice(0, 3);
  } catch (error) {
    console.warn("[keyframes] picture check skipped:", error instanceof Error ? error.message : error);
    return [];
  }
}
