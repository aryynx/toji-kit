import type { FastifyRequest } from "fastify";
import type { RateLimitRepository } from "../repositories/repository.types.ts";
import { enforceLimit } from "../utils/rate-limit.ts";

export function rateLimit(
  limits: RateLimitRepository,
  name: string,
  max: number,
  key: (request: FastifyRequest) => string,
) {
  return async (request: FastifyRequest) => enforceLimit(limits, name, key(request), max);
}
