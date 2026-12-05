import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { z } from "zod";
import { textAI } from "../ai/text";
import { CHARACTER_STYLES, CHARACTER_TYPES, values } from "../constants";
import { resizeToJpeg } from "../media/resize";

/**
 * "Start from a sample": the creator uploads a picture or pastes a link, AI reads the character in it
 * and fills the form, and the picture is used as a reference so the looks come out like the sample.
 */

/** Longest side of a stored sample. */
export const SAMPLE_SIZE = 1024;
const MAX_DOWNLOAD = 12 * 1024 * 1024;
const MAX_DATA_URL = 900 * 1024; // the form is sent as a server action (1 MB limit)

// ---------- Sample from a data URL (made in the browser, already shrunk) ----------

/** Decodes the sample the form sends ("data:image/jpeg;base64,..."). Returns null when there is none or it is invalid. */
export function decodeSample(value: unknown): Buffer | null {
  if (typeof value !== "string" || !value || value.length > MAX_DATA_URL) return null;
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!m) return null;
  const data = Buffer.from(m[2], "base64");
  // Check the file really is an image of that kind (magic bytes).
  const jpeg = data[0] === 0xff && data[1] === 0xd8;
  const png = data.subarray(0, 4).toString("hex") === "89504e47";
  const webp = data.subarray(0, 4).toString() === "RIFF" && data.subarray(8, 12).toString() === "WEBP";
  return jpeg || png || webp ? data : null;
}

export const toDataUrl = (jpeg: Buffer) => `data:image/jpeg;base64,${jpeg.toString("base64")}`;

// ---------- Sample from a link ----------

/** True for loopback, private, link-local and other non-public addresses. */
function isPrivateAddress(ip: string) {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7));
    return v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  );
}

async function assertPublicUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("That is not a valid link.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http and https links work.");
  if (url.username || url.password) throw new Error("Links with a login in them are not allowed.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addresses.length) throw new Error("That website could not be found.");
  if (addresses.some(isPrivateAddress)) throw new Error("Only links to public websites work.");
  return url;
}

/** Fetches a public URL, following up to 3 redirects and checking each one. */
async function fetchPublic(raw: string) {
  let url = await assertPublicUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; StudioSampleFetcher/1.0)", accept: "image/*,text/html;q=0.8" },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = await assertPublicUrl(new URL(res.headers.get("location")!, url).toString());
      continue;
    }
    if (!res.ok) throw new Error(`The link did not open (HTTP ${res.status}).`);
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > MAX_DOWNLOAD) throw new Error("The picture is too big (12 MB max).");
    // Read with a size cap: content-length can be missing or wrong.
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_DOWNLOAD) {
        await reader.cancel();
        throw new Error("The picture is too big (12 MB max).");
      }
      chunks.push(value);
    }
    return { url, type: (res.headers.get("content-type") ?? "").toLowerCase(), body: Buffer.concat(chunks) };
  }
  throw new Error("The link redirects too many times.");
}

/** The main picture of a web page (og:image / twitter:image), for links to a post instead of the image itself. */
function pageImage(html: string, base: URL) {
  const tag = /<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image)["'][^>]*>/i.exec(html)?.[0];
  const content = tag && /content=["']([^"']+)["']/i.exec(tag)?.[1];
  if (!content) return null;
  try {
    return new URL(content.replace(/&amp;/g, "&"), base).toString();
  } catch {
    return null;
  }
}

/** Downloads the picture behind a link (an image or a page that shows one) and returns it as a small JPEG. */
export async function sampleFromLink(link: string): Promise<Buffer> {
  let got = await fetchPublic(link.trim());
  if (got.type.startsWith("text/html")) {
    const image = pageImage(got.body.toString("utf8", 0, Math.min(got.body.length, 500_000)), got.url);
    if (!image) throw new Error("No picture was found on that page. Copy the image address instead (right-click the picture → Copy image address).");
    got = await fetchPublic(image);
  }
  if (!got.type.startsWith("image/") || got.type.includes("svg")) throw new Error("That link is not a picture (PNG, JPG or WebP).");
  try {
    return await resizeToJpeg(got.body, SAMPLE_SIZE);
  } catch {
    throw new Error("That picture could not be read. Try another one.");
  }
}

// ---------- Reading the character in the sample ----------

const sampleSchema = z.object({
  name: z.string().trim().min(2).max(40).catch("New character"),
  type: z.enum(values(CHARACTER_TYPES)).catch("animal-human"),
  style: z.enum(values(CHARACTER_STYLES)).catch("3d-animated"),
  description: z.string().trim().min(10).max(1000),
  outfit: z.string().trim().max(200).catch(""),
  accessories: z.string().trim().max(200).catch(""),
  personality: z.string().trim().max(200).catch(""),
  known: z.boolean().catch(false),
});
export type SampleReading = z.infer<typeof sampleSchema>;

/** AI looks at the sample and describes the character in it, ready for the character form. */
export async function readSample(image: Buffer, hint: string): Promise<SampleReading> {
  const raw = await textAI.generate(
    [
      "Describe the character in this picture so an image model can draw the same character again.",
      hint ? `The picture may show more than one character. Describe only this one: ${hint}` : "If there is more than one character, describe the main one (the biggest or most central).",
    ].join("\n"),
    {
      system: `You are a character designer for AI-animated short videos. Look at the picture and fill a character form.
- type: "animal-human" (animal with a human body or clothes), "animal", "human" or "creature".
- style: the picture's art style: "3d-animated", "realistic", "anime", "cartoon" or "clay".
- description: 2-3 sentences in English: species, body shape, size, face, eye colour, fur/skin/hair colours and patterns.
- outfit and accessories: short phrases, exact colours and details (patterns, prints, rips, jewellery). Empty if none.
- personality: 2-4 words that fit the expression and pose.
- name: a short catchy original name that fits (not a real or famous name).
- known: true only if this is a well-known character from a film, cartoon, game or brand, or a real person.
Never name real people or existing characters in any field.
Reply as JSON: {"name","type","style","description","outfit","accessories","personality","known"}`,
      json: true,
      timeoutMs: 40_000,
      images: [{ mimeType: "image/jpeg", data: await resizeToJpeg(image, 768) }],
    },
  );
  return sampleSchema.parse(JSON.parse(raw));
}
