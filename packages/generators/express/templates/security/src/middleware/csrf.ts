import type { RequestHandler } from "express";
import { assertCsrf } from "../utils/csrf.ts";

export const requireCsrfHeader: RequestHandler = (req, _res, next) => {
  assertCsrf(req.method, req.get("x-csrf-protection"));
  next();
};
