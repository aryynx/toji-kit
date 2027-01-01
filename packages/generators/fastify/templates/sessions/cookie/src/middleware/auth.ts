import type { FastifyRequest } from "fastify";
import type { SessionRepository, User } from "../repositories/repository.types.ts";
import { sessionUser } from "../services/session.service.ts";
import { readSessionCookie } from "../utils/cookie.ts";
import { HttpError } from "../utils/http-error.ts";

declare module "fastify" {
  interface FastifyRequest {
    user?: User;
  }
}

/** Use as a preHandler on any route that needs a logged-in user. The user is in request.user. */
export function requireAuth(sessions: SessionRepository) {
  return async (request: FastifyRequest) => {
    const token = readSessionCookie(request.headers.cookie);
    const user = token ? await sessionUser(sessions, token) : null;
    if (!user) throw new HttpError(401, "You are not logged in.");
    request.user = user;
  };
}

/** Use as a preHandler after requireAuth on routes that need a verified email. */
export async function requireVerified(request: FastifyRequest) {
  if (!request.user?.verified) throw new HttpError(403, "Verify your email first.");
}
