// #file email-password
import type { AppOptions } from "../config/env.ts";
import type { Repository, User } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { requestVerification, verifyEmail } from "../services/verification.service.ts";
import { parseToken } from "../validators/auth.validator.ts";

const noContent = () => new Response(null, { status: 204 });

export function verificationController(repo: Repository, mailer: Mailer, options: AppOptions) {
  async function send({ user }: { user: User }) {
    await requestVerification(repo, mailer, options.appUrl, user);
    return noContent();
  }

  async function verify({ user, body }: { user: User; body: unknown }) {
    await verifyEmail(repo, user, parseToken(body).token);
    return noContent();
  }

  return { send, verify };
}
