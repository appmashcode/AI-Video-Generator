import type { NextRequest } from "next/server";
import { speak } from "@/lib/ai/tts";
import { LANGUAGES, VOICES, type Language } from "@/lib/constants";
import { getSession } from "@/lib/session";
import { loadFile, saveFile } from "@/lib/storage";

const SAMPLE: Record<Language, string> = {
  "roman-urdu": "Assalam o alaikum! Main aapki video ki awaaz hoon. Chaliye, kuch zabardast banate hain!",
  urdu: "السلام علیکم! میں آپ کی ویڈیو کی آواز ہوں۔ چلیے، کچھ زبردست بناتے ہیں!",
  hindi: "नमस्ते! मैं आपकी वीडियो की आवाज़ हूँ। चलिए, कुछ ज़बरदस्त बनाते हैं!",
  english: "Hi there! I'm the voice of your video. Let's make something amazing!",
};

/** In Roman Urdu, character voices say a line that shows off who they are. */
const CHARACTER_LINES: Record<string, string> = {
  hero: "Fikar na karo dosto! Jab tak main hoon, koi kuch nahi bigaad sakta!",
  boss: "Is shehar mein... sirf ek hi boss hai. Aur woh... main hoon.",
  villain: "Hehehe... aaj raat poora bazaar meri jaib mein hoga.",
  comic: "Arey bhai bhai bhai! Mera plan suno, ekdum zabardast hai! Hahaha!",
  uncle: "Aaj kal ke bachay! Hamare zamane mein toh aisa bilkul nahi hota tha!",
  anchor: "Breaking news! Shehar mein aaj ek bohat hi ajeeb waqia pesh aaya hai!",
  heroine: "Aap fikar na karein, hum milkar sab kuch theek kar lenge.",
  "taunting-wife": "Haan haan, tum toh kuch kar hi nahi sakte! Zara padosan ka shohar dekho!",
  aunty: "Hai Allah! Tumhein pata hai padosiyon ke ghar kal kya hua?",
  dadi: "Jeetay raho beta... aao, dadi ke paas baitho.",
  kid: "Mummy mummy! Main ne kuch nahi kiya, sach mein!",
  critter: "Cheese! Mujhe cheese chahiye, abhi ke abhi!",
  "little-girl": "Hihihi! Dekho dekho, main ne kitni pyaari tasveer banayi!",
};

/**
 * A short sample of an AI voice. Made once per voice and language, then served from storage,
 * so listening again costs no AI quota. A sample from the backup voice (when Gemini is busy) is not kept,
 * so the real voice is heard once Gemini is back.
 */
export async function GET(req: NextRequest) {
  if (!(await getSession())) return new Response("Unauthorized", { status: 401 });
  const voice = req.nextUrl.searchParams.get("voice") ?? "";
  const language = (req.nextUrl.searchParams.get("language") ?? "roman-urdu") as Language;
  if (!VOICES.some((v) => v.value === voice) || !LANGUAGES.some((l) => l.value === language)) {
    return new Response("Unknown voice", { status: 400 });
  }

  const cached = await loadFile(`voice-previews/${voice}-${language}.wav`);
  if (cached) return audio(cached, "wav");
  try {
    const text = (language === "roman-urdu" && CHARACTER_LINES[voice]) || SAMPLE[language];
    const spoken = await speak(text, voice, language);
    if (spoken.provider.startsWith("gemini")) await saveFile(`voice-previews/${voice}-${language}.wav`, spoken.audio);
    return audio(spoken.audio, spoken.format);
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Could not make the sample", { status: 502 });
  }
}

function audio(data: Buffer, ext: string) {
  return new Response(new Uint8Array(data), {
    headers: { "content-type": ext === "wav" ? "audio/wav" : "audio/mpeg", "cache-control": "private, max-age=86400" },
  });
}
