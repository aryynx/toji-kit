import type { Query } from "./query.ts";
import type { SessionRepository, User } from "./repository.types.ts";

export function sessionRepository(db: Query): SessionRepository {
  return {
    createSession: (tokenHash, userId, expiresAt) =>
      db.run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [tokenHash, userId, expiresAt]),
    findSessionUser: (tokenHash) =>
      db.first<User>(
        "SELECT users.id, users.email, email_verified AS verified FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = $1 AND expires_at > now()",
        [tokenHash],
      ),
    deleteSession: (tokenHash) => db.run("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]),
    deleteUserSessions: (userId) => db.run("DELETE FROM sessions WHERE user_id = $1", [userId]),
  };
}
