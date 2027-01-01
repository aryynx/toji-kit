// Reads the request, calls a service, sends the reply.
import type { FastifyReply, FastifyRequest } from "fastify";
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
  async function signUp(request: FastifyRequest, reply: FastifyReply) {
    const { email, password } = parseCredentials(request.body);
    reply.status(201);
    return { user: await register(repo, email, password) };
  }

  async function logIn(request: FastifyRequest, reply: FastifyReply) {
    const { email, password } = parseCredentials(request.body);
    const user = await authenticate(repo, email, password);
    reply.header("set-cookie", sessionCookie(await startSession(repo, user.id), options.production));
    return { user };
  }

  async function forgotPassword(request: FastifyRequest) {
    const { email } = parseEmail(request.body);
    await requestReset(repo, mailer, options.appUrl, email);
    return SENT;
  }

  async function newPassword(request: FastifyRequest, reply: FastifyReply) {
    const { token, password } = parseReset(request.body);
    await resetPassword(repo, token, password);
    return reply.status(204).send();
  }

  async function logOut(request: FastifyRequest, reply: FastifyReply) {
    const token = readSessionCookie(request.headers.cookie);
    if (token) await endSession(repo, token);
    return reply.header("set-cookie", clearedSessionCookie(options.production)).status(204).send();
  }

  async function me(request: FastifyRequest) {
    return { user: request.user };
  }

  return { signUp, logIn, forgotPassword, newPassword, logOut, me };
}
