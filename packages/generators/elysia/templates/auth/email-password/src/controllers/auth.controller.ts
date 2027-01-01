// Reads the request, calls a service, builds the reply.
import type { AppOptions } from "../config/env.ts";
import type { Repository } from "../repositories/repository.types.ts";
import { authenticate, register } from "../services/auth.service.ts";
import type { Mailer } from "../services/mail.service.ts";
import { requestReset, resetPassword } from "../services/password-reset.service.ts";
import { endSession, startSession } from "../services/session.service.ts";
import { clearedSessionCookie, readSessionCookie, sessionCookie } from "../utils/cookie.ts";
import { parseCredentials, parseEmail, parseReset } from "../validators/auth.validator.ts";

// The same answer either way, so nobody can find out who has an account.
const SENT = { message: "If that email has an account, a reset link is on its way." };

type Incoming = { request: Request; body: unknown; set: { status?: unknown; headers: Record<string, unknown> } };

const noContent = () => new Response(null, { status: 204 });

export function authController(repo: Repository, mailer: Mailer, options: AppOptions) {
  async function signUp({ body, set }: Incoming) {
    const { email, password } = parseCredentials(body);
    const user = await register(repo, email, password);
    set.status = 201;
    return { user };
  }

  async function logIn({ body, set }: Incoming) {
    const { email, password } = parseCredentials(body);
    const user = await authenticate(repo, email, password);
    set.headers["set-cookie"] = sessionCookie(await startSession(repo, user.id), options.production);
    return { user };
  }

  async function forgotPassword({ body }: Incoming) {
    const { email } = parseEmail(body);
    await requestReset(repo, mailer, options.appUrl, email);
    return SENT;
  }

  async function newPassword({ body }: Incoming) {
    const { token, password } = parseReset(body);
    await resetPassword(repo, token, password);
    return noContent();
  }

  async function logOut({ request, set }: Incoming) {
    const token = readSessionCookie(request.headers.get("cookie"));
    if (token) await endSession(repo, token);
    set.headers["set-cookie"] = clearedSessionCookie(options.production);
    return noContent();
  }

  return { signUp, logIn, forgotPassword, newPassword, logOut };
}
