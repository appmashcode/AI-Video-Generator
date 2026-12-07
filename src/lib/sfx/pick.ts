import "server-only";
import { z } from "zod";
import { textAI } from "../ai/text";
import { cleanSounds, soundMenu, type SceneSound } from "./sounds";

type PickScene = { durationSec: number; place?: string; visual: string; motion?: string; dialogue?: { speaker: string; line: string }[] };

const replySchema = z.object({
  scenes: z.array(z.object({ sounds: z.array(z.object({ sound: z.unknown(), at: z.unknown() }).partial()).catch([]) }).catch({ sounds: [] })),
});

/**
 * Picks sound effects for every scene of a script that has none (older scripts, or after edits),
 * reading the whole story so ambient sounds carry on across scenes in the same place and weather.
 * Throws when the AI is unavailable or answers with the wrong number of scenes.
 */
export async function pickSounds(script: { logline?: string; world?: string; scenes: PickScene[] }): Promise<SceneSound[][]> {
  const system = `You are the sound designer of short animated cartoon videos (YouTube Shorts, Reels, TikTok).
For every numbered scene, pick 0 to 3 sound effects a viewer would really hear in that shot, using the exact ids from the list.
- One ambient sound for the place and weather when it has one: rain while it rains (heavy-rain in a storm), traffic on a busy road, crickets at night, sizzle while cooking, crowd at a party. Scenes in the same place and weather keep the same ambient sound so it carries on across the cut.
- Spot sounds for the key actions and comic beats, with "at" = seconds into the scene when it happens (inside the scene's length): a thunder clap as he looks up, a knock before the door opens, a boing or punch when someone falls, a ding when an idea hits, a sad-trombone when the plan fails, dun-dun on a shocking reveal.
- Every sound must match what we see (no rain in a dry room, no knock without a door). A quiet scene with no spot sound is fine; do not overdo it.
${soundMenu()}
Reply with JSON only: {"scenes": [{"sounds": [{"sound": string, "at": number}]}]}, exactly ${script.scenes.length} scenes in order.`;
  const prompt = [
    script.logline ? `Story: ${script.logline}` : "",
    script.world ? `World: ${script.world}` : "",
    `Scenes:\n${script.scenes
      .map((s, i) => {
        const lines = (s.dialogue ?? []).map((d) => `${d.speaker}: ${d.line}`).join(" / ");
        return `${i + 1}. (${s.durationSec}s)${s.place ? ` [${s.place}]` : ""} ${s.visual}${s.motion ? ` Motion: ${s.motion}` : ""}${lines ? ` Dialogue: ${lines}` : ""}`;
      })
      .join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const raw = await textAI.generate(prompt, { system, json: true, timeoutMs: 45_000 });
  const reply = replySchema.parse(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, "")));
  if (reply.scenes.length !== script.scenes.length) throw new Error(`the AI answered for ${reply.scenes.length} of ${script.scenes.length} scenes`);
  return reply.scenes.map((s, i) => cleanSounds(s.sounds, script.scenes[i].durationSec));
}
