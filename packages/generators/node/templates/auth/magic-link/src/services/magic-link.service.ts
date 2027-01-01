// #file magic-link
import type { EmailTokenRepository, User, UserRepository } from "../repositories/repository.types.ts";
import { HttpError } from "../utils/http-error.ts";
import { hashToken, newToken } from "../utils/token.ts";
import type { Mailer } from "./mail.service.ts";
import { accountFor } from "./proven-email.service.ts";

const LIFETIME_MS = 15 * 60 * 1000;

/** No account is made here: only opening the link proves the email is theirs. */
export async function requestMagicLink(repo: EmailTokenRepository, mailer: Mailer, appUrl: string, email: string) {
  const token = newToken();
  await repo.createEmailToken(hashToken(token), email, "magic", new Date(Date.now() + LIFETIME_MS));
  // Not awaited, so the reply takes the same time whoever asks.
  mailer
    .send(
      email,
      "Your login link",
      `Open this link within 15 minutes to log in:\n${appUrl}/magic-link?token=${token}\n\nIf you did not ask for it, ignore this message.`,
    )
    .catch((error: Error) => console.error("Could not send the login link:", error.message));
}

export async function useMagicLink(repo: EmailTokenRepository & UserRepository, token: string): Promise<User> {
  const email = await repo.takeEmailToken(hashToken(token), "magic");
  if (!email) throw new HttpError(400, "That login link is invalid or has expired.");
  return accountFor(repo, email);
}
