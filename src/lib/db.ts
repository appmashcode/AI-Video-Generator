import "server-only";
import mongoose from "mongoose";
import { env } from "./env";

// Reuse one connection across hot reloads in development.
const globalForMongo = globalThis as unknown as { mongoosePromise?: Promise<typeof mongoose> };

export function connectDB(): Promise<typeof mongoose> {
  if (!globalForMongo.mongoosePromise) {
    globalForMongo.mongoosePromise = mongoose
      .connect(env().MONGODB_URI, { serverSelectionTimeoutMS: 10_000 })
      .catch((error) => {
        globalForMongo.mongoosePromise = undefined; // allow a retry on the next request
        throw error;
      });
  }
  return globalForMongo.mongoosePromise;
}
