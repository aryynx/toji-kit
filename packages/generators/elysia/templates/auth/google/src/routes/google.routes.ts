// #file google
import { Elysia } from "elysia";
import type { AppOptions } from "../config/env.ts";
import { googleController } from "../controllers/google.controller.ts";
import { clientIp, rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";

export function googleRoutes(repo: Repository, options: AppOptions) {
  const google = googleController(repo, options);
  const limit = rateLimit(repo, "google", 30, ({ request }) => clientIp(request, options.trustProxy));
  return new Elysia({ prefix: "/auth" })
    .get("/google", google.start)
    .get("/google/callback", google.callback, { beforeHandle: limit });
}
