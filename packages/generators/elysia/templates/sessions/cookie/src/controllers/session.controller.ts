import type { AppOptions } from "../config/env.ts";
import type { SessionRepository } from "../repositories/repository.types.ts";
import { endSession } from "../services/session.service.ts";
import { clearedSessionCookie, readSessionCookie } from "../utils/cookie.ts";

export function sessionController(repo: SessionRepository, options: AppOptions) {
  async function logOut({ request, set }: { request: Request; set: { headers: Record<string, unknown> } }) {
    const token = readSessionCookie(request.headers.get("cookie"));
    if (token) await endSession(repo, token);
    set.headers["set-cookie"] = clearedSessionCookie(options.production);
    return new Response(null, { status: 204 });
  }

  return { logOut };
}
