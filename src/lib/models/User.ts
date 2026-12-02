import "server-only";
import { Schema, type InferSchemaType } from "mongoose";
import { defineModel } from "./define-model";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    credits: { type: Number, default: 100 },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;

export const User = defineModel<UserDoc>("User", userSchema);
