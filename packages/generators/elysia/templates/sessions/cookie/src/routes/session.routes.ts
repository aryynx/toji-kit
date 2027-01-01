// Log out and "who am I", whichever way the user logged in.
import { Elysia } from "elysia";
import type { AppOptions } from "../config/env.ts";
import { sessionController } from "../controllers/session.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import type { SessionRepository } from "../repositories/repository.types.ts";

export function sessionRoutes(repo: SessionRepository, options: AppOptions) {
  const session = sessionController(repo, options);
  return (
    new Elysia({ prefix: "/auth" })
      .post("/logout", session.logOut)
      // Every route below needs a logged-in user.
      .resolve(requireAuth(repo))
      .get("/me", ({ user }) => ({ user }))
  );
}
