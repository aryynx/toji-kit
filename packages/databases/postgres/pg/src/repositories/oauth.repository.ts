// #file google
import type { Query } from "./query.ts";
import type { OAuthRepository, User } from "./repository.types.ts";

export function oauthRepository(db: Query): OAuthRepository {
  return {
    findUserByOAuth: (provider, subject) =>
      db.first<User>(
        "SELECT users.id, users.email, email_verified AS verified FROM oauth_accounts JOIN users ON users.id = user_id WHERE provider = $1 AND subject = $2",
        [provider, subject],
      ),
    linkOAuth: (provider, subject, userId) =>
      db.run("INSERT INTO oauth_accounts (provider, subject, user_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [
        provider,
        subject,
        userId,
      ]),
  };
}
