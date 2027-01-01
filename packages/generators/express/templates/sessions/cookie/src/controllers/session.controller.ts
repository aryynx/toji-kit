import type { RequestHandler } from "express";
import type { AppOptions } from "../config/env.ts";
import type { RoleRepository, SessionRepository } from "../repositories/repository.types.ts";
import { endSession } from "../services/session.service.ts";
import { clearedSessionCookie, readSessionCookie } from "../utils/cookie.ts";

export function sessionController(repo: SessionRepository & RoleRepository, options: AppOptions) {
  const logOut: RequestHandler = async (req, res) => {
    const token = readSessionCookie(req.headers.cookie);
    if (token) await endSession(repo, token);
    res.setHeader("set-cookie", clearedSessionCookie(options.production));
    res.status(204).end();
  };

  const me: RequestHandler = async (_req, res) => {
    const { user } = res.locals;
    res.json({ user: { ...user, role: (await repo.isAdmin(user.id)) ? "admin" : "user" } });
  };

  return { logOut, me };
}
