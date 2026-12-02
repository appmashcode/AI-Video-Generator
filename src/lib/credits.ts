import "server-only";
import { connectDB } from "./db";
import { User } from "./models/User";

/** Atomically takes credits. Returns false (and takes nothing) if the balance is too low. */
export async function spendCredits(userId: string, amount: number): Promise<boolean> {
  if (amount <= 0) return true;
  await connectDB();
  const res = await User.updateOne({ _id: userId, credits: { $gte: amount } }, { $inc: { credits: -amount } });
  return res.modifiedCount === 1;
}

export async function refundCredits(userId: string, amount: number) {
  if (amount <= 0) return;
  await connectDB();
  await User.updateOne({ _id: userId }, { $inc: { credits: amount } });
}
