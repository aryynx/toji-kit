import { errorReply } from "../utils/error-reply.ts";
import { HttpError } from "../utils/http-error.ts";

export function handleError({ error, set }: { error: unknown; set: { status?: unknown; headers: object } }) {
  // Elysia wraps errors thrown while reading the body.
  const cause = (error as { cause?: unknown }).cause;
  const { status, headers, body } = errorReply(cause instanceof HttpError ? cause : error);
  set.status = status;
  Object.assign(set.headers, headers);
  return body;
}
