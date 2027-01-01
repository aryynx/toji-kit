// Which URL calls what, and the checks in front of it.
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { AppOptions } from "../config/env.ts";
import { authController } from "../controllers/auth.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import { rateLimit } from "../middleware/rate-limit.ts";
import type { Repository } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { accountKey, LIMITS } from "../utils/rate-limit.ts";

export function authRoutes(repo: Repository, mailer: Mailer, options: AppOptions) {
  return async (app: FastifyInstance) => {
    const auth = authController(repo, mailer, options);
    const byIp = (name: string, max: number) => rateLimit(repo, name, max, (request: FastifyRequest) => request.ip);
    const byAccount = (name: string, max: number) =>
      rateLimit(repo, name, max, (request: FastifyRequest) => accountKey(request.ip, request.body));

    app.post("/register", { preHandler: byIp("register", LIMITS.register) }, auth.signUp);
    app.post(
      "/login",
      { preHandler: [byIp("login", LIMITS.login), byAccount("login-account", LIMITS.loginAccount)] },
      auth.logIn,
    );
    app.post(
      "/forgot-password",
      { preHandler: [byIp("forgot", LIMITS.forgot), byAccount("forgot-account", LIMITS.forgotAccount)] },
      auth.forgotPassword,
    );
    app.post("/reset-password", { preHandler: byIp("reset", LIMITS.reset) }, auth.newPassword);
    app.post("/logout", auth.logOut);
    app.get("/me", { preHandler: requireAuth(repo) }, auth.me);
  };
}
