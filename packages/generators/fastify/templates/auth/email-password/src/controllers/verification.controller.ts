// #file email-password
import type { FastifyReply, FastifyRequest } from "fastify";
import type { AppOptions } from "../config/env.ts";
import type { Repository } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { requestVerification, verifyEmail } from "../services/verification.service.ts";
import { parseToken } from "../validators/auth.validator.ts";

export function verificationController(repo: Repository, mailer: Mailer, options: AppOptions) {
  async function send(request: FastifyRequest, reply: FastifyReply) {
    await requestVerification(repo, mailer, options.appUrl, request.user!);
    return reply.status(204).send();
  }

  async function verify(request: FastifyRequest, reply: FastifyReply) {
    await verifyEmail(repo, request.user!, parseToken(request.body).token);
    return reply.status(204).send();
  }

  return { send, verify };
}
