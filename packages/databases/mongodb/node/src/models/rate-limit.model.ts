import type { Collection } from "mongodb";

export type RateLimitDoc = { _id: string; count: number; resetAt: Date };

export async function indexRateLimits(limits: Collection<RateLimitDoc>) {
  await limits.createIndex({ resetAt: 1 }, { expireAfterSeconds: 0 });
}
