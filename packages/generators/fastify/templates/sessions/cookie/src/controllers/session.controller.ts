import type { FastifyReply, FastifyRequest } from "fastify";
import type { AppOptions } from "../config/env.ts";
import type { SessionRepository } from "../repositories/repository.types.ts";
import { endSession } from "../services/session.service.ts";
import { clearedSessionCookie, readSessionCookie } from "../utils/cookie.ts";

export function sessionController(repo: SessionRepository, options: AppOptions) {
  async function logOut(request: FastifyRequest, reply: FastifyReply) {
    const token = readSessionCookie(request.headers.cookie);
    if (token) await endSession(repo, token);
    return reply.header("set-cookie", clearedSessionCookie(options.production)).status(204).send();
  }

  async function me(request: FastifyRequest) {
    return { user: request.user };
  }

  return { logOut, me };
}
