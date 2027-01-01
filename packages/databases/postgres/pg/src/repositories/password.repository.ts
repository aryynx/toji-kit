// #file email-password
import type { Query } from "./query.ts";
import type { PasswordRepository, StoredUser, User } from "./repository.types.ts";

export function passwordRepository(db: Query): PasswordRepository {
  return {
    // One statement, so a user is never left without the password they signed up with.
    createUserWithPassword: (email, passwordHash) =>
      db.first<User>(
        `WITH created AS (
           INSERT INTO users (email) VALUES ($1) ON CONFLICT (email) DO NOTHING RETURNING id, email, email_verified AS verified
         ), saved AS (
           INSERT INTO password_credentials (user_id, password_hash) SELECT id, $2 FROM created
         )
         SELECT id, email, verified FROM created`,
        [email, passwordHash],
      ),
    findCredentials: (email) =>
      db.first<StoredUser>(
        'SELECT users.id, users.email, email_verified AS verified, password_hash AS "passwordHash" FROM users JOIN password_credentials ON user_id = users.id WHERE email = $1',
        [email],
      ),
    setPassword: (userId, passwordHash) =>
      db.run(
        "INSERT INTO password_credentials (user_id, password_hash) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash",
        [userId, passwordHash],
      ),
  };
}
