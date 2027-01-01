// #file email-password
import { Elysia } from "elysia";
import type { AppOptions } from "../config/env.ts";
import { verificationController } from "../controllers/verification.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import { clientIp, rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { LIMITS } from "../utils/rate-limit.ts";

export function verificationRoutes(repo: Repository, mailer: Mailer, options: AppOptions) {
  const verification = verificationController(repo, mailer, options);
  const byIp = (name: string, max: number) =>
    rateLimit(repo, name, max, ({ request }) => clientIp(request, options.trustProxy));

  return (
    new Elysia({ prefix: "/auth" })
      // Every route below needs a logged-in user.
      .resolve(requireAuth(repo))
      .post("/send-verification", verification.send, { beforeHandle: byIp("send-verification", LIMITS.sendVerification) })
      .post("/verify-email", verification.verify, { beforeHandle: byIp("verify", LIMITS.verify) })
  );
}
