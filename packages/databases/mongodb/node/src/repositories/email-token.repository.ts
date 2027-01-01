// #file email-password|magic-link
import type { Db } from "mongodb";
import type { EmailTokenDoc } from "../models/email-token.model.ts";
import type { EmailTokenRepository } from "./repository.types.ts";

export function emailTokenRepository(db: Db): EmailTokenRepository {
  const tokens = db.collection<EmailTokenDoc>("emailTokens");
  return {
    async createEmailToken(tokenHash, subject, purpose, expiresAt) {
      await tokens.insertOne({ _id: tokenHash, subject, purpose, expiresAt });
    },
    async takeEmailToken(tokenHash, purpose) {
      const found = await tokens.findOneAndDelete({ _id: tokenHash, purpose, expiresAt: { $gt: new Date() } });
      return found?.subject ?? null;
    },
  };
}
