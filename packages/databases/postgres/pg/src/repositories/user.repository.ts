import type { Query } from "./query.ts";
import type { User, UserRepository } from "./repository.types.ts";

const USER = "id, email, email_verified AS verified";

// #if google|magic-link
// Ways into an account, apart from Google itself.
const WAYS_IN: [table: string, owner: string][] = [
  ["password_credentials", "user_id"], // #email-password
  ["email_tokens", "subject"], // #email-password
  ["sessions", "user_id"],
];

// One statement, so it happens completely or not at all. A verified account is left alone.
const CLAIM = `WITH claimed AS (UPDATE users SET email_verified = true WHERE id = $1 AND NOT email_verified RETURNING id)
  ${WAYS_IN.map(([table, owner]) => {
    const match = owner === "subject" ? "(SELECT id::text FROM claimed)" : "(SELECT id FROM claimed)";
    return `, removed_${table} AS (DELETE FROM ${table} WHERE ${owner} IN ${match})`;
  }).join("")}
  SELECT 1`;
// #endif

export function userRepository(db: Query): UserRepository {
  return {
    findUserByEmail: (email) => db.first<User>(`SELECT ${USER} FROM users WHERE email = $1`, [email]),
    createUser: (email) =>
      db.first<User>(`INSERT INTO users (email) VALUES ($1) ON CONFLICT (email) DO NOTHING RETURNING ${USER}`, [email]),
    markEmailVerified: (userId) => db.run("UPDATE users SET email_verified = true WHERE id = $1", [userId]), // #email-password
    claimAccount: (userId) => db.run(CLAIM, [userId]), // #google|magic-link
  };
}
