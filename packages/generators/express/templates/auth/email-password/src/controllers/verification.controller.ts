// #file email-password
import type { RequestHandler } from "express";
import type { AppOptions } from "../config/env.ts";
import type { Repository } from "../repositories/repository.types.ts";
import type { Mailer } from "../services/mail.service.ts";
import { requestVerification, verifyEmail } from "../services/verification.service.ts";
import { parseToken } from "../validators/auth.validator.ts";

export function verificationController(repo: Repository, mailer: Mailer, options: AppOptions) {
  const send: RequestHandler = async (_req, res) => {
    await requestVerification(repo, mailer, options.appUrl, res.locals.user);
    res.status(204).end();
  };

  const verify: RequestHandler = async (req, res) => {
    await verifyEmail(repo, res.locals.user, parseToken(req.body).token);
    res.status(204).end();
  };

  return { send, verify };
}
