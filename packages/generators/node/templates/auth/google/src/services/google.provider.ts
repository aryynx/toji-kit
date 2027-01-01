// #file google
// Talks to Google with the OpenID Connect code flow and PKCE. No extra packages needed.
import { createHash, randomBytes } from "node:crypto";
import { HttpError } from "../utils/http-error.ts";

const AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Replaced in tests, so they never call Google. */
  send?: typeof fetch;
};
export type GoogleIdentity = { subject: string; email: string };
/** Kept in a short-lived HttpOnly cookie between leaving for Google and coming back. */
export type Attempt = { state: string; nonce: string; verifier: string };

const random = () => randomBytes(32).toString("base64url");
export const newAttempt = (): Attempt => ({ state: random(), nonce: random(), verifier: random() });

export function authorizationUrl(config: GoogleConfig, attempt: Attempt): string {
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: "openid email",
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge: createHash("sha256").update(attempt.verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return url.href;
}

const refused = () => new HttpError(401, "Google sign-in failed. Try again.");

export async function exchangeCode(
  config: GoogleConfig,
  code: string,
  attempt: Attempt,
): Promise<GoogleIdentity> {
  const response = await (config.send ?? fetch)(TOKEN, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      code_verifier: attempt.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw refused();
  const { id_token: idToken } = (await response.json()) as { id_token?: string };
  // The token came straight from Google over TLS, which OpenID Connect accepts in place of
  // checking its signature. Never use this function on a token that a browser sent.
  const payload = idToken?.split(".")[1];
  if (!payload) throw refused();
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  const valid =
    ["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) &&
    claims.aud === config.clientId &&
    claims.exp * 1000 > Date.now() &&
    claims.nonce === attempt.nonce &&
    claims.email_verified === true &&
    typeof claims.sub === "string" &&
    typeof claims.email === "string";
  if (!valid) throw refused();
  return { subject: claims.sub, email: claims.email.toLowerCase() };
}
