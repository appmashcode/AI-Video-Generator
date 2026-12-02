import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Local file storage under <project>/storage. Later this can move to Cloudflare R2
 * without changing callers: they only pass relative keys like "characters/<id>/<file>".
 */
const ROOT = path.join(process.cwd(), "storage");

function resolveKey(key: string) {
  const full = path.resolve(ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export async function saveFile(key: string, data: Buffer) {
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
}

export async function loadFile(key: string): Promise<Buffer | null> {
  try {
    return await readFile(resolveKey(key));
  } catch {
    return null;
  }
}

export async function removeFolder(key: string) {
  await rm(resolveKey(key), { recursive: true, force: true });
}

export async function removeFile(key: string) {
  await rm(resolveKey(key), { force: true });
}
