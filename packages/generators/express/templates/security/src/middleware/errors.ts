import type { ErrorRequestHandler, RequestHandler } from "express";
import { errorReply } from "../utils/error-reply.ts";
import { HttpError } from "../utils/http-error.ts";

export const notFound: RequestHandler = () => {
  throw new HttpError(404, "Not found.");
};

export const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  const { status, headers, body } = errorReply(error);
  res.status(status).set(headers).json(body);
};
