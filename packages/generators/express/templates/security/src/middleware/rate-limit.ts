import type { Request, RequestHandler } from "express";
import type { RateLimitRepository } from "../repositories/repository.types.ts";
import { enforceLimit } from "../utils/rate-limit.ts";

export function rateLimit(
  limits: RateLimitRepository,
  name: string,
  max: number,
  key: (req: Request) => string,
): RequestHandler {
  return async (req, _res, next) => {
    await enforceLimit(limits, name, key(req), max);
    next();
  };
}
