// #file google
import type { AppOptions } from "../config/env.ts";
import type { Repository } from "../repositories/repository.types.ts";
import { finishGoogle, type Redirect, startGoogle } from "../services/google.flow.ts";

function send({ location, cookies }: Redirect): Response {
  const headers = new Headers({ location });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

export function googleController(repo: Repository, options: AppOptions) {
  const start = () => send(startGoogle(options));
  const callback = async ({ query, request }: { query: Record<string, unknown>; request: Request }) =>
    send(await finishGoogle(repo, options, query, request.headers.get("cookie")));
  return { start, callback };
}
