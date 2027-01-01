import type { RequestHandler } from "express";
import type { SessionRepository } from "../repositories/repository.types.ts";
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
