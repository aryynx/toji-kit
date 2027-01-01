// Puts the MongoDB repositories together behind one client.
import { MongoClient } from "mongodb";
import { indexRateLimits, type RateLimitDoc } from "../models/rate-limit.model.ts";
import { type EmailTokenDoc, indexEmailTokens } from "../models/email-token.model.ts"; // #email-password|magic-link
import { indexSessions, type SessionDoc } from "../models/session.model.ts";
import { indexUsers, type UserDoc } from "../models/user.model.ts";
import { emailTokenRepository } from "./email-token.repository.ts"; // #email-password|magic-link
import { oauthRepository } from "./oauth.repository.ts"; // #google
import { passwordRepository } from "./password.repository.ts"; // #email-password
import { rateLimitRepository } from "./rate-limit.repository.ts";
import type { Repository } from "./repository.types.ts";
import { roleRepository } from "./role.repository.ts";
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
      await indexEmailTokens(db.collection<EmailTokenDoc>("emailTokens")); // #email-password|magic-link
      await indexRateLimits(db.collection<RateLimitDoc>("rateLimits"));
    },
    close: () => client.close(),
    ...userRepository(db),
    ...sessionRepository(db),
    ...roleRepository(db),
    ...passwordRepository(db), // #email-password
    ...emailTokenRepository(db), // #email-password|magic-link
    ...oauthRepository(db), // #google
    ...rateLimitRepository(db),
  };
}
