// Builds and reads the session cookie as plain header text, so every framework can use it.
import { SESSION_LIFETIME_MS } from "../services/session.service.ts";

const attributes = (production: boolean) => `Path=/; HttpOnly; SameSite=Lax${production ? "; Secure" : ""}`;

export const readSessionCookie = (header: string | undefined | null) =>
  header?.match(/(?:^|;\s*)session=([A-Za-z0-9_-]{20,100})/)?.[1];

export const sessionCookie = (token: string, production: boolean) =>
  `session=${token}; Max-Age=${SESSION_LIFETIME_MS / 1000}; ${attributes(production)}`;

export const clearedSessionCookie = (production: boolean) => `session=; Max-Age=0; ${attributes(production)}`;
