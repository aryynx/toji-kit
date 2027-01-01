// #file email-password|magic-link
import type { Collection } from "mongodb";

export type EmailTokenDoc = { _id: string; subject: string; purpose: string; expiresAt: Date };

export async function indexEmailTokens(tokens: Collection<EmailTokenDoc>) {
  // MongoDB removes expired documents by itself.
  await tokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}
