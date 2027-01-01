// #file google
import type { FastifyInstance } from "fastify";
import type { AppOptions } from "../config/env.ts";
import { googleController } from "../controllers/google.controller.ts";
import { rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";

export function googleRoutes(repo: Repository, options: AppOptions) {
  return async (app: FastifyInstance) => {
    const google = googleController(repo, options);
    app.get("/google", google.start);
    app.get("/google/callback", { preHandler: rateLimit(repo, "google", 30, (request) => request.ip) }, google.callback);
  };
}
