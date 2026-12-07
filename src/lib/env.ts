import "server-only";
import { z } from "zod";

const schema = z.object({
  MONGODB_URI: z.string().startsWith("mongodb", "MONGODB_URI must be a MongoDB connection string"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GROQ_API_KEY: z.string().optional().default(""),
  PEXELS_API_KEY: z.string().optional().default(""),
  /** Free key from freesound.org: real recorded sound effects. Without it, sound effects are made with FFmpeg. */
  FREESOUND_API_KEY: z.string().optional().default(""),
  FFMPEG_PATH: z.string().optional().default("ffmpeg"),
  FFPROBE_PATH: z.string().optional().default("ffprobe"),
  CLOUDFLARE_ACCOUNT_ID: z.string().optional().default(""),
  CLOUDFLARE_API_TOKEN: z.string().optional().default(""),
  /** "on" to use Gemini images as a backup when Cloudflare's free allowance is used up (needs billing). */
  GEMINI_IMAGES: z.string().optional().default("off"),
  /** "on" lets new people create accounts; off (default) means only existing accounts can log in. */
  ALLOW_SIGNUP: z.string().optional().default("off"),
  /** Filled into the login form, for a single-account studio on your own PC. Leave empty to show an empty form. */
  LOGIN_EMAIL: z.string().optional().default(""),
  LOGIN_PASSWORD: z.string().optional().default(""),
  /** Local GPU tools (free). Python of the venv that has JoyVASA's packages, and the JoyVASA folder. */
  LOCAL_AI_PYTHON: z.string().optional().default(""),
  JOYVASA_DIR: z.string().optional().default(""),
  /** Local image-to-video: ComfyUI folder, its Python, and the folder with the Wan 2.2 model files. */
  COMFYUI_DIR: z.string().optional().default(""),
  COMFYUI_PYTHON: z.string().optional().default(""),
  LOCAL_VIDEO_MODELS_DIR: z.string().optional().default(""),
});

export type Env = z.infer<typeof schema>;

/**
 * Validated server environment. Read lazily so builds don't fail on missing values, and not cached,
 * so edits to .env.local apply as soon as Next.js reloads it (parsing is cheap).
 */
export function env(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment variables (check .env.local):\n${problems}`);
  }
  return parsed.data;
}
