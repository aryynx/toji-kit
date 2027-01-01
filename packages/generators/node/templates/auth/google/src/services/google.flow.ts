// #file google
// The two steps of signing in with Google, written once for every framework.
import type { AppOptions } from "../config/env.ts";
import type { OAuthUserStore } from "../repositories/oauth.repository.types.ts";
import type { SessionRepository } from "../repositories/repository.types.ts";
import { readSessionCookie, sessionCookie } from "../utils/cookie.ts";
import { authorizationUrl, exchangeCode, newAttempt } from "./google.provider.ts";
import { signInWithGoogle } from "./google.service.ts";
import { sessionUser, startSession } from "./session.service.ts";

export type Redirect = { location: string; cookies: string[] };

const attemptCookie = (value: string, seconds: number, production: boolean) =>
  `oauth=${value}; Max-Age=${seconds}; Path=/auth/google; HttpOnly; SameSite=Lax${production ? "; Secure" : ""}`;

export function startGoogle(options: AppOptions): Redirect {
  const attempt = newAttempt();
  const value = `${attempt.state}.${attempt.nonce}.${attempt.verifier}`;
  return {
    location: authorizationUrl(options.google, attempt),
    cookies: [attemptCookie(value, 600, options.production)],
  };
}

export async function finishGoogle(
  store: OAuthUserStore & SessionRepository,
  options: AppOptions,
  query: { code?: unknown; state?: unknown },
  cookieHeader: string | undefined | null,
): Promise<Redirect> {
  const back = (error?: string, ...cookies: string[]): Redirect => {
    const url = new URL(options.appUrl);
    if (error) url.searchParams.set("error", error);
    return { location: url.href, cookies: [attemptCookie("", 0, options.production), ...cookies] };
  };

  const saved = cookieHeader?.match(/(?:^|;\s*)oauth=([A-Za-z0-9_.-]+)/)?.[1] ?? "";
  const [state, nonce, verifier] = saved.split(".");
  // The state proves this browser started the attempt, so nobody can log you in as themselves.
  if (!state || !nonce || !verifier || query.state !== state || typeof query.code !== "string") {
    return back("google_failed");
  }

  let identity;
  try {
    identity = await exchangeCode(options.google, query.code, { state, nonce, verifier });
  } catch (error) {
    console.error("Google sign-in failed:", (error as Error).message);
    return back("google_failed");
  }

  const token = readSessionCookie(cookieHeader);
  const loggedIn = token ? await sessionUser(store, token) : null;
  const result = await signInWithGoogle(store, identity, loggedIn);
  if ("error" in result) return back(result.error);
  return back(undefined, sessionCookie(await startSession(store, result.user.id), options.production));
}
