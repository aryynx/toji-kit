// Everything under /admin. The two checks cover every route added to this router.
import { Router } from "express";
import { requireAdmin, requireAuth } from "../middleware/auth.ts";
import type { RoleRepository, SessionRepository } from "../repositories/repository.types.ts";

export function adminRoutes(repo: SessionRepository & RoleRepository) {
  const router = Router();
  router.use(requireAuth(repo), requireAdmin(repo));

  // Add your admin routes below this line.
  router.get("/check", (_req, res) => {
    res.json({ admin: true });
  });

  return router;
}
