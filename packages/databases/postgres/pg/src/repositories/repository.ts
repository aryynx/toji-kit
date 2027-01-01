// Puts the PostgreSQL repositories together behind one connection pool.
import pg from "pg";
import { RATE_LIMITS_TABLE } from "../models/rate-limit.model.ts";
import { RESET_TOKENS_TABLE } from "../models/reset-token.model.ts";
import { SESSIONS_TABLE } from "../models/session.model.ts";
import { USERS_TABLE } from "../models/user.model.ts";
import { query } from "./query.ts";
import { rateLimitRepository } from "./rate-limit.repository.ts";
import type { Repository } from "./repository.types.ts";
import { resetTokenRepository } from "./reset-token.repository.ts";
import { sessionRepository } from "./session.repository.ts";
import { userRepository } from "./user.repository.ts";

// The lock stops two copies of the app creating the same tables at once.
// Users comes first: other tables refer to it. Add your own tables to this list.
const SCHEMA = [
  "SELECT pg_advisory_xact_lock(727274);",
  USERS_TABLE,
  SESSIONS_TABLE,
  RESET_TOKENS_TABLE,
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
    ...resetTokenRepository(db),
    ...rateLimitRepository(db),
  };
}
