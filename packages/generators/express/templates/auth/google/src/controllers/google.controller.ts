// #file google
import type { RequestHandler, Response } from "express";
import type { AppOptions } from "../config/env.ts";
import type { Repository } from "../repositories/repository.types.ts";
import { finishGoogle, type Redirect, startGoogle } from "../services/google.flow.ts";

const send = (res: Response, { location, cookies }: Redirect) => {
  res.setHeader("set-cookie", cookies);
  res.redirect(location);
};

export function googleController(repo: Repository, options: AppOptions) {
  const start: RequestHandler = (_req, res) => send(res, startGoogle(options));
  const callback: RequestHandler = async (req, res) =>
    send(res, await finishGoogle(repo, options, req.query, req.headers.cookie));
  return { start, callback };
}
