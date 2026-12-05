import "server-only";
import { isValidObjectId } from "mongoose";
import { dnaForScene } from "../ai/character-dna";
import { textAI } from "../ai/text";
import { keyframeAI, REFERENCE_SIZE } from "../ai/image";
import { CHARACTER_STYLES, EXPRESSIONS, SHEET_VIEWS } from "../constants";
import { connectDB } from "../db";
import { resizeToJpeg } from "../media/resize";
import { Character } from "../models/Character";
import { loadFile, removeFile, saveFile } from "../storage";

type Kind = { group: "sheet" | "expressions"; kind: string };
export type SheetResult = { made: number; errors: string[]; failed: string[] }; // failed: the kinds that could not be drawn

const key = (id: string, file: string) => `characters/${id}/${file}`;

async function loadCharacter(userId: string, id: string) {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  return Character.findOne({ _id: id, userId }).lean();
}

/** The main look as a small reference image (what Flux 2 copies the character from). */
async function masterReference(id: string, masterFile: string | null | undefined) {
  if (!masterFile) throw new Error("Choose a main look first.");
  const original = await loadFile(key(id, masterFile));
  if (!original) throw new Error("The main look image is missing.");
  return resizeToJpeg(original, REFERENCE_SIZE);
}

function promptFor(kind: Kind, look: string, style: string) {
  const styleText = CHARACTER_STYLES.find((s) => s.value === style)?.prompt ?? CHARACTER_STYLES[0].prompt;
  const what =
    kind.group === "sheet"
      ? SHEET_VIEWS.find((v) => v.value === kind.kind)!.prompt
      : `close-up portrait of the head and shoulders only, ${EXPRESSIONS.find((e) => e.value === kind.kind)!.prompt}`;
  // Framing goes first: otherwise the model tends to copy the reference's full-body pose.
  return `${what}, one single character with one head. The exact same character as in the reference image: same face, head, colours, outfit and accessories.${look ? ` ${look}.` : ""} ${styleText}, plain light grey studio background, soft even lighting, highly detailed, no text`;
}

const isSafetyRefusal = (error: unknown) => error instanceof Error && /safety filter/i.test(error.message);
const labelOfKind = (k: Kind) => (k.group === "sheet" ? SHEET_VIEWS : EXPRESSIONS).find((x) => x.value === k.kind)?.label ?? k.kind;

/**
 * Draws character-sheet views and/or expressions from the main look, a few at a time.
 * Replaces any earlier image of the same kind.
 */
export async function generateSheet(userId: string, id: string, kinds: Kind[]): Promise<SheetResult> {
  const character = await loadCharacter(userId, id);
  if (!character) return { made: 0, errors: ["Character not found."], failed: [] };
  let ref: Buffer;
  try {
    ref = await masterReference(id, character.masterFile);
  } catch (error) {
    return { made: 0, errors: [error instanceof Error ? error.message : String(error)], failed: kinds.map((k) => k.kind) };
  }
  const look = dnaForScene(character.dnaPrompt);
  const result: SheetResult = { made: 0, errors: [], failed: [] };
  const queue = [...kinds];

  const worker = async () => {
    for (let k = queue.shift(); k; k = queue.shift()) {
      try {
        const size = k.group === "sheet" && k.kind !== "closeup" ? { width: 768, height: 1024 } : { width: 768, height: 768 };
        const style = character.style ?? "3d-animated";
        let data: Buffer;
        try {
          ({ data } = await keyframeAI.generate(promptFor(k, look, style), { references: [ref], ...size }));
        } catch (error) {
          // The safety filter sometimes trips on harmless words in the long description: try once more
          // with the reference picture alone (it already shows the character).
          if (!isSafetyRefusal(error)) throw error;
          ({ data } = await keyframeAI.generate(promptFor(k, "", style), { references: [ref], ...size }));
        }
        const file = `${k.group}-${k.kind}-${Date.now()}.jpg`;
        await saveFile(key(id, file), data);
        const fresh = await Character.findOne({ _id: id, userId }, { [k.group]: 1 }).lean();
        const list = ((fresh?.[k.group] ?? []) as { kind: string; file: string }[]).filter((e) => e.kind !== k.kind);
        const old = ((fresh?.[k.group] ?? []) as { kind: string; file: string }[]).find((e) => e.kind === k.kind);
        await Character.updateOne({ _id: id, userId }, { $set: { [k.group]: [...list, { kind: k.kind, file }], sheetFrom: character.masterFile } });
        if (old) await removeFile(key(id, old.file));
        result.made++;
      } catch (error) {
        result.failed.push(k.kind);
        result.errors.push(
          isSafetyRefusal(error)
            ? `${labelOfKind(k)}: the image model's safety filter refused it twice. Try that one again.`
            : `${labelOfKind(k)}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, kinds.length) }, worker));
  return result;
}

/** "Make the suit red": draws a changed version of the main look and makes it the new main look. */
export async function editLook(userId: string, id: string, instruction: string): Promise<{ ok: boolean; error?: string }> {
  const character = await loadCharacter(userId, id);
  if (!character) return { ok: false, error: "Character not found." };
  try {
    const ref = await masterReference(id, character.masterFile);
    const style = CHARACTER_STYLES.find((s) => s.value === character.style)?.prompt ?? CHARACTER_STYLES[0].prompt;
    const prompt = `The same character as in the reference image, with one change: ${instruction}. Keep everything else exactly the same: face, body, other clothes and colours. Full body, front view, standing, ${style}, plain light grey studio background, soft lighting, highly detailed, no text`;
    const { data } = await keyframeAI.generate(prompt, { references: [ref], width: 768, height: 1024 });
    const file = `edit-${Date.now()}.jpg`;
    await saveFile(key(id, file), data);
    const dnaPrompt = await updateDna(character.dnaPrompt, instruction);
    await Character.updateOne(
      { _id: id, userId },
      { $push: { images: { file, prompt: `Edit: ${instruction}`, provider: "edit" } }, $set: { masterFile: file, dnaPrompt } },
    );
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Rewrites the character DNA so its text matches the edited look (otherwise prompts and the reference disagree). */
async function updateDna(dna: string, instruction: string) {
  try {
    const raw = await textAI.generate(JSON.stringify({ description: dna, change: instruction }), {
      system:
        'You update image-prompt descriptions of a character. Apply the change to the description, replacing anything it contradicts, and keep every other word as it is. Reply as JSON: {"description": "..."}',
      json: true,
      timeoutMs: 25_000,
    });
    const updated = (JSON.parse(raw) as { description?: unknown }).description;
    if (typeof updated === "string" && updated.trim().length > 20) return updated.trim();
  } catch (error) {
    console.warn("[character edit] could not rewrite DNA:", error instanceof Error ? error.message : error);
  }
  return `${dna.replace(/[\s.]+$/, "")}. Change: ${instruction}`;
}
