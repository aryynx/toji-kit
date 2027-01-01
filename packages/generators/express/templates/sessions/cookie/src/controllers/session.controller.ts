import type { RequestHandler } from "express";
import type { AppOptions } from "../config/env.ts";
import type { SessionRepository } from "../repositories/repository.types.ts";
import { endSession } from "../services/session.service.ts";
import { clearedSessionCookie, readSessionCookie } from "../utils/cookie.ts";

export function sessionController(repo: SessionRepository, options: AppOptions) {
  const logOut: RequestHandler = async (req, res) => {
    const token = readSessionCookie(req.headers.cookie);
    if (token) await endSession(repo, token);
    res.setHeader("set-cookie", clearedSessionCookie(options.production));
    res.status(204).end();
  };

  const me: RequestHandler = (_req, res) => {
    res.json({ user: res.locals.user });
  };

  return { logOut, me };
}
