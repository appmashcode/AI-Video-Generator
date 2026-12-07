import "server-only";
import { cache } from "react";
import { connectDB } from "./db";
import { env } from "./env";
import { AppSetting } from "./models/AppSetting";

const SETTING_KEY = "geminiImages";

/**
 * Whether Gemini may draw images when Cloudflare's free images are used up: switched on in Settings,
 * or always on with GEMINI_IMAGES=on in .env.local. Read from the database on every request.
 */
export const geminiImagesOn = cache(async (): Promise<boolean> => {
  if (env().GEMINI_IMAGES === "on") return true;
  await connectDB();
  const doc = await AppSetting.findOne({ key: SETTING_KEY }).lean();
  return doc?.value === "on";
});

/** True when .env.local forces the backup on (the Settings switch cannot turn it off then). */
export const geminiImagesForced = () => env().GEMINI_IMAGES === "on";

export async function setGeminiImages(on: boolean) {
  await connectDB();
  await AppSetting.updateOne({ key: SETTING_KEY }, { $set: { value: on ? "on" : "off" } }, { upsert: true });
}
