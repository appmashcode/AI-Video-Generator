import "server-only";
import { Schema } from "mongoose";
import { defineModel } from "./define-model";

/**
 * Usage of one AI service by one key set on one UTC day.
 * `amount` is in the service's unit (Cloudflare: estimated neurons, Groq: audio seconds, Gemini: requests).
 */
export interface ApiUsageDoc {
  day: string; // "2026-12-02" (UTC)
  keyset: string;
  service: string;
  amount: number;
  requests: number;
  exhausted: boolean; // the service said this key's free allowance is used up
  limitedAt: Date | null; // last time the service refused because of a limit
  limits: Record<string, string> | null; // latest rate-limit headers the service sent (Groq)
  updatedAt: Date;
}

const apiUsageSchema = new Schema(
  {
    day: { type: String, required: true },
    keyset: { type: String, required: true },
    service: { type: String, required: true },
    amount: { type: Number, default: 0 },
    requests: { type: Number, default: 0 },
    exhausted: { type: Boolean, default: false },
    limitedAt: { type: Date, default: null },
    limits: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);
apiUsageSchema.index({ day: 1, keyset: 1, service: 1 }, { unique: true });

export const ApiUsage = defineModel<ApiUsageDoc>("ApiUsage", apiUsageSchema);
