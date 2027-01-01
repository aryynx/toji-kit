// #file email-password
import type { Collection, ObjectId } from "mongodb";

export type ResetTokenDoc = { _id: string; userId: ObjectId; expiresAt: Date };

export async function indexResetTokens(resets: Collection<ResetTokenDoc>) {
  // MongoDB removes expired documents by itself.
  await resets.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}
