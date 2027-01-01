import type { Query } from "./query.ts";
import type { RateLimitRepository } from "./repository.types.ts";

const HIT = `
  INSERT INTO rate_limits AS r (key, count, reset_at)
  VALUES ($1, 1, now() + $2 * interval '1 millisecond')
  ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN r.reset_at <= now() THEN 1 ELSE r.count + 1 END,
    reset_at = CASE WHEN r.reset_at <= now() THEN EXCLUDED.reset_at ELSE r.reset_at END
  RETURNING count, reset_at AS "resetAt"
`;

export function rateLimitRepository(db: Query): RateLimitRepository {
  return {
    hit: async (key, windowMs) => (await db.first<{ count: number; resetAt: Date }>(HIT, [key, windowMs]))!,
  };
}
