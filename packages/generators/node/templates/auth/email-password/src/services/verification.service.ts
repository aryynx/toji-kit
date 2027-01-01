// #file email-password
import type { EmailTokenRepository, User, UserRepository } from "../repositories/repository.types.ts";
import { HttpError } from "../utils/http-error.ts";
import { hashToken, newToken } from "../utils/token.ts";
import type { Mailer } from "./mail.service.ts";

const LIFETIME_MS = 24 * 60 * 60 * 1000;

export async function requestVerification(repo: EmailTokenRepository, mailer: Mailer, appUrl: string, user: User) {
  if (user.verified) return;
  const token = newToken();
  await repo.createEmailToken(hashToken(token), user.id, "verify", new Date(Date.now() + LIFETIME_MS));
  // Not awaited: signing up should not wait for, or fail with, the mail server.
  mailer
    .send(
      user.email,
      "Verify your email",
      `Log in, then open this link within 24 hours:\n${appUrl}/verify-email?token=${token}\n\nIf you did not sign up, ignore this message.`,
    )
    .catch((error: Error) => console.error("Could not send the verification email:", error.message));
}

/**
 * The person must be logged in to the account the link was made for. Otherwise someone could sign up
 * with your email and their password, and your click would verify their password.
 */
export async function verifyEmail(repo: EmailTokenRepository & UserRepository, user: User, token: string) {
  const userId = await repo.takeEmailToken(hashToken(token), "verify");
  if (userId !== user.id) throw new HttpError(400, "That verification link is invalid or has expired.");
  await repo.markEmailVerified(userId);
}
