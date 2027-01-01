// #file email-password
import { type Db, ObjectId } from "mongodb";
import type { ResetTokenDoc } from "../models/reset-token.model.ts";
import type { ResetTokenRepository } from "./repository.types.ts";

export function resetTokenRepository(db: Db): ResetTokenRepository {
  const resets = db.collection<ResetTokenDoc>("resetTokens");
  return {
    async createResetToken(tokenHash, userId, expiresAt) {
      await resets.insertOne({ _id: tokenHash, userId: new ObjectId(userId), expiresAt });
    },
    async takeResetToken(tokenHash) {
      const found = await resets.findOneAndDelete({ _id: tokenHash, expiresAt: { $gt: new Date() } });
      return found?.userId.toHexString() ?? null;
    },
  };
}
