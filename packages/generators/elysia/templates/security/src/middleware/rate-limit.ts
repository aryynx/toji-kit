import type { RateLimitRepository } from "../repositories/repository.types.ts";
import { enforceLimit } from "../utils/rate-limit.ts";

type Incoming = { request: Request; body: unknown };

/** The client's address. Behind a load balancer it is the last X-Forwarded-For entry. */
export function clientIp(request: Request, trustProxy = false): string {
  const forwarded = trustProxy ? request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() : undefined;
  return forwarded || ((request as Request & { ip?: string }).ip ?? "");
}

export function rateLimit(limits: RateLimitRepository, name: string, max: number, key: (incoming: Incoming) => string) {
  return async ({ request, body }: Incoming): Promise<void> => enforceLimit(limits, name, key({ request, body }), max);
}
