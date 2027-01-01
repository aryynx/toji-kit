import type { FastifyReply, FastifyRequest } from "fastify";
import { errorReply } from "../utils/error-reply.ts";
import { HttpError } from "../utils/http-error.ts";

export function handleError(error: unknown, _request: FastifyRequest, reply: FastifyReply) {
  const { status, headers, body } = errorReply(error);
  return reply.status(status).headers(headers).send(body);
}

export function notFound(): never {
  throw new HttpError(404, "Not found.");
}
