import type { RequestHandler } from "express";
import { SECURITY_HEADERS } from "../utils/security-headers.ts";

export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.set(SECURITY_HEADERS);
  next();
};
