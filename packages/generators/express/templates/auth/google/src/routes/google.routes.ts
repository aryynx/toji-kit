// #file google
import { Router } from "express";
import type { AppOptions } from "../config/env.ts";
import { googleController } from "../controllers/google.controller.ts";
import { rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";

export function googleRoutes(repo: Repository, options: AppOptions) {
  const router = Router();
  const google = googleController(repo, options);
  router.get("/google", google.start);
  router.get("/google/callback", rateLimit(repo, "google", 30, (req) => req.ip ?? ""), google.callback);
  return router;
}
