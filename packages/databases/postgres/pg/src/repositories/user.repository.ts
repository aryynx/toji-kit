import type { Query } from "./query.ts";
import type { User, UserRepository } from "./repository.types.ts";

export function userRepository(db: Query): UserRepository {
  return {
    createUser: (email, passwordHash) =>
      db.first<User>(
        "INSERT INTO users (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id, email",
        [email, passwordHash],
      ),
    findUserByEmail: (email) =>
      db.first('SELECT id, email, password_hash AS "passwordHash" FROM users WHERE email = $1', [email]),
    updatePassword: (userId, passwordHash) =>
      db.run("UPDATE users SET password_hash = $2 WHERE id = $1", [userId, passwordHash]),
  };
}
