import "server-only";
import { Schema, type InferSchemaType } from "mongoose";
import { defineModel } from "./define-model";
import { CHARACTER_STYLES, CHARACTER_TYPES, values } from "../constants";

const imageSchema = new Schema(
  {
    file: { type: String, required: true }, // e.g. "1733140000000-0.jpg", stored at storage/characters/<id>/<file>
    prompt: { type: String, required: true },
    provider: { type: String, required: true },
  },
  { _id: false, timestamps: { createdAt: true, updatedAt: false } },
);

const characterSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: values(CHARACTER_TYPES), default: "animal-human" },
    style: { type: String, enum: values(CHARACTER_STYLES), default: "3d-animated" },
    description: { type: String, default: "", trim: true },
    outfit: { type: String, default: "", trim: true },
    accessories: { type: String, default: "", trim: true },
    personality: { type: String, default: "", trim: true },
    dnaPrompt: { type: String, required: true },
    images: { type: [imageSchema], default: [] },
    masterFile: { type: String, default: null },
    // Character sheet (angles) and expressions, drawn from the main look. Same storage folder as images.
    sheet: { type: [new Schema({ kind: String, file: String }, { _id: false })], default: [] },
    expressions: { type: [new Schema({ kind: String, file: String }, { _id: false })], default: [] },
    sheetFrom: { type: String, default: null }, // the main look the sheet/expressions were drawn from
    voice: { type: String, default: null }, // fixed AI voice used in every project
    sampleFile: { type: String, default: null }, // the creator's sample picture; new looks are drawn from it
  },
  { timestamps: true },
);

export type CharacterDoc = InferSchemaType<typeof characterSchema>;

export const Character = defineModel<CharacterDoc>("Character", characterSchema);
