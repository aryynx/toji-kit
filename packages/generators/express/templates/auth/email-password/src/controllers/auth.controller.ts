// Reads the request, calls a service, sends the reply.
import type { RequestHandler } from "express";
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

export function authController(repo: Repository, mailer: Mailer, options: AppOptions) {
  const signUp: RequestHandler = async (req, res) => {
    const { email, password } = parseCredentials(req.body);
    res.status(201).json({ user: await register(repo, email, password) });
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

  const logOut: RequestHandler = async (req, res) => {
    const token = readSessionCookie(req.headers.cookie);
    if (token) await endSession(repo, token);
    res.setHeader("set-cookie", clearedSessionCookie(options.production));
    res.status(204).end();
  };

  const me: RequestHandler = (_req, res) => {
    res.json({ user: res.locals.user });
  };

  return { signUp, logIn, forgotPassword, newPassword, logOut, me };
}
