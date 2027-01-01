import { HttpError } from "./http-error.ts";

/** Turns any error into the reply a client may see. Details of server errors stay in the log. */
export function errorReply(error: unknown) {
  const { status: direct, statusCode } = (error ?? {}) as { status?: unknown; statusCode?: unknown };
  const claimed = typeof direct === "number" ? direct : statusCode;
  const status = typeof claimed === "number" && claimed >= 400 && claimed < 500 ? claimed : 500;
  if (status === 500) console.error(error);
  const message =
    error instanceof HttpError
      ? error.message
      : status === 500
        ? "Something went wrong."
        : status === 404
          ? "Not found."
          : "Invalid request.";
  return { status, headers: error instanceof HttpError ? error.headers : {}, body: { error: { message } } };
}
