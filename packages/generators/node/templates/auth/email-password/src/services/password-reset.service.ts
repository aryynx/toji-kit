import type { EmailTokenRepository, PasswordRepository, SessionRepository, UserRepository } from "../repositories/repository.types.ts";
import { HttpError } from "../utils/http-error.ts";
import { hashPassword } from "../utils/password.ts";
import { hashToken, newToken } from "../utils/token.ts";
import type { Mailer } from "./mail.service.ts";

const LIFETIME_MS = 30 * 60 * 1000;

export async function requestReset(repo: UserRepository & EmailTokenRepository, mailer: Mailer, appUrl: string, email: string) {
  const user = await repo.findUserByEmail(email);
  if (!user) return;
  const token = newToken();
  await repo.createEmailToken(hashToken(token), user.id, "reset", new Date(Date.now() + LIFETIME_MS));
  // Not awaited: waiting would show, by timing, which emails are registered.
  mailer
    .send(
      user.email,
      "Reset your password",
      `Open this link within 30 minutes:\n${appUrl}/reset-password?token=${token}\n\nIf you did not ask for this, ignore this message.`,
    )
    .catch((error: Error) => console.error("Could not send the reset email:", error.message));
}

export async function resetPassword(repo: PasswordRepository & SessionRepository & EmailTokenRepository & UserRepository, token: string, password: string) {
  const userId = await repo.takeEmailToken(hashToken(token), "reset");
  if (!userId) throw new HttpError(400, "That reset link is invalid or has expired.");
  await repo.setPassword(userId, await hashPassword(password));
  // Only someone who reads this inbox could get here.
  await repo.markEmailVerified(userId);
  // Anyone who was logged in with the old password is logged out.
  await repo.deleteUserSessions(userId);
}
