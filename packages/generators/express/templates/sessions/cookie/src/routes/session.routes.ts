// Log out and "who am I", whichever way the user logged in.
import { Router } from "express";
import type { AppOptions } from "../config/env.ts";
import { sessionController } from "../controllers/session.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import type { RoleRepository, SessionRepository } from "../repositories/repository.types.ts";

export function sessionRoutes(repo: SessionRepository & RoleRepository, options: AppOptions) {
  const router = Router();
  const session = sessionController(repo, options);
  router.post("/logout", session.logOut);
  router.get("/me", requireAuth(repo), session.me);
  return router;
}
