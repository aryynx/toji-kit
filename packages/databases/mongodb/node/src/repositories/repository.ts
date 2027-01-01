// Puts the MongoDB repositories together behind one client.
import { MongoClient } from "mongodb";
import { indexRateLimits, type RateLimitDoc } from "../models/rate-limit.model.ts";
import { indexResetTokens, type ResetTokenDoc } from "../models/reset-token.model.ts"; // #email-password
import { indexSessions, type SessionDoc } from "../models/session.model.ts";
import { indexUsers, type UserDoc } from "../models/user.model.ts";
import { oauthRepository } from "./oauth.repository.ts"; // #google
import { passwordRepository } from "./password.repository.ts"; // #email-password
import { rateLimitRepository } from "./rate-limit.repository.ts";
import type { Repository } from "./repository.types.ts";
import { resetTokenRepository } from "./reset-token.repository.ts"; // #email-password
import { sessionRepository } from "./session.repository.ts";
import { userRepository } from "./user.repository.ts";

export function createRepository(url: string): Repository {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
  // "test" is the driver's name for "none given".
  const db = client.db(client.options.dbName === "test" ? "app" : client.options.dbName);

  return {
    async init() {
      await client.connect();
      await indexUsers(db.collection<UserDoc>("users"));
      await indexSessions(db.collection<SessionDoc>("sessions"));
      await indexResetTokens(db.collection<ResetTokenDoc>("resetTokens")); // #email-password
      await indexRateLimits(db.collection<RateLimitDoc>("rateLimits"));
    },
    close: () => client.close(),
    ...userRepository(db),
    ...sessionRepository(db),
    ...passwordRepository(db), // #email-password
    ...resetTokenRepository(db), // #email-password
    ...oauthRepository(db), // #google
    ...rateLimitRepository(db),
  };
}
