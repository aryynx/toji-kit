// #file magic-link
import { type Request, Router } from "express";
import type { AppOptions } from "../config/env.ts";
import { magicLinkController } from "../controllers/magic-link.controller.ts";
import { rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { accountKey, LIMITS } from "../utils/rate-limit.ts";

export function magicLinkRoutes(repo: Repository, mailer: Mailer, options: AppOptions) {
  const router = Router();
  const magic = magicLinkController(repo, mailer, options);
  const byIp = (name: string, max: number) => rateLimit(repo, name, max, (req: Request) => req.ip ?? "");
  const byAccount = (name: string, max: number) =>
    rateLimit(repo, name, max, (req: Request) => accountKey(req.ip ?? "", req.body));

  router.post("/magic-link", byIp("magic", LIMITS.magic), byAccount("magic-account", LIMITS.magicAccount), magic.send);
  router.post("/magic-link/verify", byIp("magic-verify", LIMITS.magicVerify), magic.logIn);
  return router;
}
