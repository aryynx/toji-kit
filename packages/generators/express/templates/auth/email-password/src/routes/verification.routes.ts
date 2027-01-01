// #file email-password
import { type Request, Router } from "express";
import type { AppOptions } from "../config/env.ts";
import { verificationController } from "../controllers/verification.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import { rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { LIMITS } from "../utils/rate-limit.ts";

export function verificationRoutes(repo: Repository, mailer: Mailer, options: AppOptions) {
  const router = Router();
  const verification = verificationController(repo, mailer, options);
  const byIp = (name: string, max: number) => rateLimit(repo, name, max, (req: Request) => req.ip ?? "");

  router.post("/send-verification", byIp("send-verification", LIMITS.sendVerification), requireAuth(repo), verification.send);
  router.post("/verify-email", byIp("verify", LIMITS.verify), requireAuth(repo), verification.verify);
  return router;
}
