import { createHash } from "node:crypto";
import type { RateLimitRepository } from "../repositories/repository.types.ts";
import { HttpError } from "./http-error.ts";

/** Attempts allowed per minute. */
export const LIMITS = { register: 30, login: 60, loginAccount: 5, forgot: 30, forgotAccount: 3, reset: 30, sendVerification: 3, verify: 30, magic: 30, magicAccount: 3, magicVerify: 30 };

// The much lower per-account limit stops guessing one account's password.
export const accountKey = (ip: string, body: unknown) =>
  `${ip} ${String((body as { email?: unknown } | null | undefined)?.email).toLowerCase()}`;

// Counts live in the database, so the limit holds across restarts and behind a load balancer.
export async function enforceLimit(limits: RateLimitRepository, name: string, key: string, max: number) {
  // Hashed, so emails and addresses are not stored.
  const id = createHash("sha256").update(`${name}\n${key}`).digest("hex");
  const { count, resetAt } = await limits.hit(id, 60_000);
  if (count > max) {
    const wait = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));
    throw new HttpError(429, "Too many attempts. Wait a minute and try again.", { "retry-after": String(wait) });
  }
}
