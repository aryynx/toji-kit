import type { RequestHandler } from "express";
import type { RoleRepository, SessionRepository } from "../repositories/repository.types.ts";
import { sessionUser } from "../services/session.service.ts";
import { readSessionCookie } from "../utils/cookie.ts";
import { HttpError } from "../utils/http-error.ts";

/** Put this before any route that needs a logged-in user. The user is in res.locals.user. */
export function requireAuth(sessions: SessionRepository): RequestHandler {
  return async (req, res, next) => {
    const token = readSessionCookie(req.headers.cookie);
    const user = token ? await sessionUser(sessions, token) : null;
    if (!user) throw new HttpError(401, "You are not logged in.");
    res.locals.user = user;
    next();
  };
}

/** Put this after requireAuth on routes that need a verified email. */
export const requireVerified: RequestHandler = (_req, res, next) => {
  if (!res.locals.user.verified) throw new HttpError(403, "Verify your email first.");
  next();
};

/** Put this after requireAuth. The database is asked every time, so removing an admin works at once. */
export function requireAdmin(roles: RoleRepository): RequestHandler {
  return async (_req, res, next) => {
    const { user } = res.locals;
    if (!user.verified || !(await roles.isAdmin(user.id))) throw new HttpError(403, "You are not allowed to do that.");
    next();
  };
}
