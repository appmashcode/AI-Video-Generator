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

/**
 * A short sample of an AI voice. Made once per voice and language, then served from storage,
 * so listening again costs no AI quota.
 */
export async function GET(req: NextRequest) {
  if (!(await getSession())) return new Response("Unauthorized", { status: 401 });
  const voice = req.nextUrl.searchParams.get("voice") ?? "";
  const language = (req.nextUrl.searchParams.get("language") ?? "roman-urdu") as Language;
  if (!VOICES.some((v) => v.value === voice) || !LANGUAGES.some((l) => l.value === language)) {
    return new Response("Unknown voice", { status: 400 });
  }

  for (const ext of ["wav", "mp3"]) {
    const cached = await loadFile(`voice-previews/${voice}-${language}.${ext}`);
    if (cached) return audio(cached, ext);
  }
  try {
    const spoken = await speak(SAMPLE[language], voice, language);
    await saveFile(`voice-previews/${voice}-${language}.${spoken.format}`, spoken.audio);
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
