import type { SessionRepository } from "../repositories/repository.types.ts";
import { sessionUser } from "../services/session.service.ts";
import { readSessionCookie } from "../utils/cookie.ts";
import { HttpError } from "../utils/http-error.ts";

/** Use with .resolve() before any route that needs a logged-in user. The route gets "user". */
export function requireAuth(sessions: SessionRepository) {
  return async ({ request }: { request: Request }) => {
    const token = readSessionCookie(request.headers.get("cookie"));
    const user = token ? await sessionUser(sessions, token) : null;
    if (!user) throw new HttpError(401, "You are not logged in.");
    return { user };
  };
}
