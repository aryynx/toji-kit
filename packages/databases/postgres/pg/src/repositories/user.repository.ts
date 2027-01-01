import type { Query } from "./query.ts";
import type { User, UserRepository } from "./repository.types.ts";

export function userRepository(db: Query): UserRepository {
  return {
    findUserByEmail: (email) => db.first<User>("SELECT id, email FROM users WHERE email = $1", [email]),
    createUser: (email) =>
      db.first<User>("INSERT INTO users (email) VALUES ($1) ON CONFLICT (email) DO NOTHING RETURNING id, email", [email]),
  };
}
