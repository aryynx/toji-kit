// #file google
import type { FastifyReply, FastifyRequest } from "fastify";
import type { AppOptions } from "../config/env.ts";
import type { Repository } from "../repositories/repository.types.ts";
import { finishGoogle, type Redirect, startGoogle } from "../services/google.flow.ts";

const send = (reply: FastifyReply, { location, cookies }: Redirect) =>
  reply.header("set-cookie", cookies).redirect(location);

export function googleController(repo: Repository, options: AppOptions) {
  const start = async (_request: FastifyRequest, reply: FastifyReply) => send(reply, startGoogle(options));
  const callback = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = request.query as { code?: unknown; state?: unknown };
    return send(reply, await finishGoogle(repo, options, query, request.headers.cookie));
  };
  return { start, callback };
}
