import "server-only";
import { Schema } from "mongoose";
import { defineModel } from "./define-model";

/**
 * Estimated Cloudflare Workers AI use for one UTC day (the free allowance resets at 00:00 UTC).
 * Cloudflare does not tell us live usage, so we add up an estimate per image we make.
 */
export interface ImageUsageDoc {
  day: string; // "2026-12-02" (UTC)
  neurons: number;
  images: number;
  exhausted: boolean; // Cloudflare said the free allowance is used up
  updatedAt: Date;
}

const imageUsageSchema = new Schema(
  {
    day: { type: String, required: true, unique: true },
    neurons: { type: Number, default: 0 },
    images: { type: Number, default: 0 },
    exhausted: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

export const ImageUsage = defineModel<ImageUsageDoc>("ImageUsage", imageUsageSchema);
