// #file email-password
// Reads the request, calls a service, sends the reply.
import type { RequestHandler } from "express";
import type { AppOptions } from "../config/env.ts";
import type { Repository } from "../repositories/repository.types.ts";
import { authenticate, register } from "../services/auth.service.ts";
import type { Mailer } from "../services/mail.service.ts";
import { requestReset, resetPassword } from "../services/password-reset.service.ts";
import { startSession } from "../services/session.service.ts";
import { requestVerification } from "../services/verification.service.ts";
import { sessionCookie } from "../utils/cookie.ts";
import { parseCredentials, parseEmail, parseReset } from "../validators/auth.validator.ts";

// The same answer either way, so nobody can find out who has an account.
const SENT = { message: "If that email has an account, a reset link is on its way." };

export function authController(repo: Repository, mailer: Mailer, options: AppOptions) {
  const signUp: RequestHandler = async (req, res) => {
    const { email, password } = parseCredentials(req.body);
    const user = await register(repo, email, password);
    await requestVerification(repo, mailer, options.appUrl, user);
    // Signed in straight away, so the link in the email works in this browser.
    res.setHeader("set-cookie", sessionCookie(await startSession(repo, user.id), options.production));
    res.status(201).json({ user });
  };

  const logIn: RequestHandler = async (req, res) => {
    const { email, password } = parseCredentials(req.body);
    const user = await authenticate(repo, email, password);
    res.setHeader("set-cookie", sessionCookie(await startSession(repo, user.id), options.production));
    res.json({ user });
  };

  const forgotPassword: RequestHandler = async (req, res) => {
    const { email } = parseEmail(req.body);
    await requestReset(repo, mailer, options.appUrl, email);
    res.json(SENT);
  };

  const newPassword: RequestHandler = async (req, res) => {
    const { token, password } = parseReset(req.body);
    await resetPassword(repo, token, password);
    res.status(204).end();
  };

  return { signUp, logIn, forgotPassword, newPassword };
}
