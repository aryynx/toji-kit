// Which URL calls what, and the middleware in front of it.
import { type Request, Router } from "express";
import type { AppOptions } from "../config/env.ts";
import { authController } from "../controllers/auth.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import { rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { accountKey, LIMITS } from "../utils/rate-limit.ts";

export function authRoutes(repo: Repository, mailer: Mailer, options: AppOptions) {
  const router = Router();
  const auth = authController(repo, mailer, options);
  const byIp = (name: string, max: number) => rateLimit(repo, name, max, (req: Request) => req.ip ?? "");
  const byAccount = (name: string, max: number) =>
    rateLimit(repo, name, max, (req: Request) => accountKey(req.ip ?? "", req.body));

  router.post("/register", byIp("register", LIMITS.register), auth.signUp);
  router.post("/login", byIp("login", LIMITS.login), byAccount("login-account", LIMITS.loginAccount), auth.logIn);
  router.post(
    "/forgot-password",
    byIp("forgot", LIMITS.forgot),
    byAccount("forgot-account", LIMITS.forgotAccount),
    auth.forgotPassword,
  );
  router.post("/reset-password", byIp("reset", LIMITS.reset), auth.newPassword);
  router.post("/logout", auth.logOut);
  router.get("/me", requireAuth(repo), auth.me);

  return router;
}
