import "server-only";
import mongoose, { type Model } from "mongoose";

/**
 * Registers a Mongoose model once. In development the model is rebuilt on every reload,
 * otherwise a running dev server keeps the old schema and silently drops new fields.
 *
 * The schema is typed loosely on purpose: passing a generic Schema to mongoose.model<T>()
 * sends TypeScript into endless type expansion.
 */
export function defineModel<T>(name: string, schema: unknown): Model<T> {
  if (process.env.NODE_ENV !== "production" && mongoose.models[name]) {
    mongoose.deleteModel(name);
  }
  const existing = mongoose.models[name];
  const created = existing ?? (mongoose.model as (n: string, s: unknown) => unknown)(name, schema);
  return created as Model<T>;
}
