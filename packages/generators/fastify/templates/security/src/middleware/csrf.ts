import type { onRequestAsyncHookHandler } from "fastify";
import { assertCsrf } from "../utils/csrf.ts";

export const requireCsrfHeader: onRequestAsyncHookHandler = async (request) => {
  assertCsrf(request.method, request.headers["x-csrf-protection"] as string | undefined);
};
