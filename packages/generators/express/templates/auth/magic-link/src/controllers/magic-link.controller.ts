// #file magic-link
import type { RequestHandler } from "express";
import type { AppOptions } from "../config/env.ts";
import type { Repository } from "../repositories/repository.types.ts";
import { requestMagicLink, useMagicLink } from "../services/magic-link.service.ts";
import type { Mailer } from "../services/mail.service.ts";
import { startSession } from "../services/session.service.ts";
import { sessionCookie } from "../utils/cookie.ts";
import { parseEmail, parseToken } from "../validators/auth.validator.ts";

export function magicLinkController(repo: Repository, mailer: Mailer, options: AppOptions) {
  const send: RequestHandler = async (req, res) => {
    await requestMagicLink(repo, mailer, options.appUrl, parseEmail(req.body).email);
    res.json({ message: "Check your email for a login link." });
  };

  // A POST from your page, not a GET: mail scanners open links and would use the token up.
  const logIn: RequestHandler = async (req, res) => {
    const user = await useMagicLink(repo, parseToken(req.body).token);
    res.setHeader("set-cookie", sessionCookie(await startSession(repo, user.id), options.production));
    res.json({ user });
  };

  return { send, logIn };
}
