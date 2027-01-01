// #file email-password
import type { Query } from "./query.ts";
import type { ResetTokenRepository } from "./repository.types.ts";

export function resetTokenRepository(db: Query): ResetTokenRepository {
  return {
    createResetToken: (tokenHash, userId, expiresAt) =>
      db.run("INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, $3)", [
        tokenHash,
        userId,
        expiresAt,
      ]),
    takeResetToken: async (tokenHash) =>
      (
        await db.first<{ userId: string }>(
          'DELETE FROM reset_tokens WHERE token_hash = $1 AND expires_at > now() RETURNING user_id AS "userId"',
          [tokenHash],
        )
      )?.userId ?? null,
  };
}
