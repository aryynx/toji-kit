// #file email-password|magic-link
import type { Query } from "./query.ts";
import type { EmailTokenRepository } from "./repository.types.ts";

export function emailTokenRepository(db: Query): EmailTokenRepository {
  return {
    createEmailToken: (tokenHash, subject, purpose, expiresAt) =>
      db.run("INSERT INTO email_tokens (token_hash, subject, purpose, expires_at) VALUES ($1, $2, $3, $4)", [
        tokenHash,
        subject,
        purpose,
        expiresAt,
      ]),
    takeEmailToken: async (tokenHash, purpose) =>
      (
        await db.first<{ subject: string }>(
          'DELETE FROM email_tokens WHERE token_hash = $1 AND purpose = $2 AND expires_at > now() RETURNING subject',
          [tokenHash, purpose],
        )
      )?.subject ?? null,
  };
}
