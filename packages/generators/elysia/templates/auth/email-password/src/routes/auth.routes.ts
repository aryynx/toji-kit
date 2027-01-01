// Which URL calls what, and the checks in front of it.
import { Elysia } from "elysia";
import type { AppOptions } from "../config/env.ts";
import { authController } from "../controllers/auth.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import { clientIp, rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { accountKey, LIMITS } from "../utils/rate-limit.ts";

export function authRoutes(repo: Repository, mailer: Mailer, options: AppOptions) {
  const auth = authController(repo, mailer, options);
  const ip = (request: Request) => clientIp(request, options.trustProxy);
  const byIp = (name: string, max: number) => rateLimit(repo, name, max, ({ request }) => ip(request));
  const byAccount = (name: string, max: number) =>
    rateLimit(repo, name, max, ({ request, body }) => accountKey(ip(request), body));

  return (
    new Elysia({ prefix: "/auth" })
      .post("/register", auth.signUp, { beforeHandle: byIp("register", LIMITS.register) })
      .post("/login", auth.logIn, {
        beforeHandle: [byIp("login", LIMITS.login), byAccount("login-account", LIMITS.loginAccount)],
      })
      .post("/forgot-password", auth.forgotPassword, {
        beforeHandle: [byIp("forgot", LIMITS.forgot), byAccount("forgot-account", LIMITS.forgotAccount)],
      })
      .post("/reset-password", auth.newPassword, { beforeHandle: byIp("reset", LIMITS.reset) })
      .post("/logout", auth.logOut)
      // Every route below needs a logged-in user.
      .resolve(requireAuth(repo))
      .get("/me", ({ user }) => ({ user }))
  );
}
