import type { Db } from "mongodb";
import type { RateLimitDoc } from "../models/rate-limit.model.ts";
import type { RateLimitRepository } from "./repository.types.ts";

export function rateLimitRepository(db: Db): RateLimitRepository {
  const limits = db.collection<RateLimitDoc>("rateLimits");
  return {
    async hit(key, windowMs) {
      const now = new Date();
      const open = { $gt: ["$resetAt", now] };
      const entry = await limits.findOneAndUpdate(
        { _id: key },
        [
          {
            $set: {
              count: { $cond: [open, { $add: ["$count", 1] }, 1] },
              resetAt: { $cond: [open, "$resetAt", new Date(now.getTime() + windowMs)] },
            },
          },
        ],
        { upsert: true, returnDocument: "after" },
      );
      return { count: entry!.count, resetAt: entry!.resetAt };
    },
  };
}
