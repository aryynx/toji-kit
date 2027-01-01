// Puts the PostgreSQL repositories together behind one connection pool.
import pg from "pg";
import { ADMINS_TABLE } from "../models/admin.model.ts";
import { RATE_LIMITS_TABLE } from "../models/rate-limit.model.ts";
import { OAUTH_ACCOUNTS_TABLE } from "../models/oauth-account.model.ts"; // #google
import { PASSWORDS_TABLE } from "../models/password.model.ts"; // #email-password
import { EMAIL_TOKENS_TABLE } from "../models/email-token.model.ts"; // #email-password|magic-link
import { SESSIONS_TABLE } from "../models/session.model.ts";
import { USERS_TABLE } from "../models/user.model.ts";
import { emailTokenRepository } from "./email-token.repository.ts"; // #email-password|magic-link
import { oauthRepository } from "./oauth.repository.ts"; // #google
import { passwordRepository } from "./password.repository.ts"; // #email-password
import { query } from "./query.ts";
import { rateLimitRepository } from "./rate-limit.repository.ts";
import type { Repository } from "./repository.types.ts";
import { roleRepository } from "./role.repository.ts";
import { sessionRepository } from "./session.repository.ts";
import { userRepository } from "./user.repository.ts";

// The lock stops two copies of the app creating the same tables at once.
// Users comes first: other tables refer to it. Add your own tables to this list.
const SCHEMA = [
  "SELECT pg_advisory_xact_lock(727274);",
  USERS_TABLE,
  SESSIONS_TABLE,
  ADMINS_TABLE,
  PASSWORDS_TABLE, // #email-password
  EMAIL_TOKENS_TABLE, // #email-password|magic-link
  OAUTH_ACCOUNTS_TABLE, // #google
  RATE_LIMITS_TABLE,
  "DELETE FROM rate_limits WHERE reset_at < now();",
].join("\n");

export function createRepository(url: string): Repository {
  const pool = new pg.Pool({ connectionString: url });
  pool.on("error", (error) => console.error("Database connection lost:", error.message));
  const db = query(pool);

  return {
    init: () => db.run(SCHEMA),
    close: () => pool.end(),
    ...userRepository(db),
    ...sessionRepository(db),
    ...roleRepository(db),
    ...passwordRepository(db), // #email-password
    ...emailTokenRepository(db), // #email-password|magic-link
    ...oauthRepository(db), // #google
    ...rateLimitRepository(db),
  };
}
