// Puts the MongoDB repositories together behind one client.
import { MongoClient } from "mongodb";
import { indexRateLimits, type RateLimitDoc } from "../models/rate-limit.model.ts";
import { indexResetTokens, type ResetTokenDoc } from "../models/reset-token.model.ts";
import { indexSessions, type SessionDoc } from "../models/session.model.ts";
import { indexUsers, type UserDoc } from "../models/user.model.ts";
import { rateLimitRepository } from "./rate-limit.repository.ts";
import type { Repository } from "./repository.types.ts";
import { resetTokenRepository } from "./reset-token.repository.ts";
import { sessionRepository } from "./session.repository.ts";
import { userRepository } from "./user.repository.ts";

export function createRepository(url: string): Repository {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
  const db = client.db();

  return {
    async init() {
      await client.connect();
      await indexUsers(db.collection<UserDoc>("users"));
      await indexSessions(db.collection<SessionDoc>("sessions"));
      await indexResetTokens(db.collection<ResetTokenDoc>("resetTokens"));
      await indexRateLimits(db.collection<RateLimitDoc>("rateLimits"));
    },
    close: () => client.close(),
    ...userRepository(db),
    ...sessionRepository(db),
    ...resetTokenRepository(db),
    ...rateLimitRepository(db),
  };
}
