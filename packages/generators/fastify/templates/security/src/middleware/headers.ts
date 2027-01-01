import type { onRequestAsyncHookHandler } from "fastify";
import { SECURITY_HEADERS } from "../utils/security-headers.ts";

export const securityHeaders: onRequestAsyncHookHandler = async (_request, reply) => {
  reply.headers(SECURITY_HEADERS);
};
