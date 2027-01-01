// Log out and "who am I", whichever way the user logged in.
import type { FastifyInstance } from "fastify";
import type { AppOptions } from "../config/env.ts";
import { sessionController } from "../controllers/session.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import type { SessionRepository } from "../repositories/repository.types.ts";

export function sessionRoutes(repo: SessionRepository, options: AppOptions) {
  return async (app: FastifyInstance) => {
    const session = sessionController(repo, options);
    app.post("/logout", session.logOut);
    app.get("/me", { preHandler: requireAuth(repo) }, session.me);
  };
}
