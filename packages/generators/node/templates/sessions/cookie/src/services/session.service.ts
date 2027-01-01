import type { SessionRepository } from "../repositories/repository.types.ts";
import { hashToken, newToken } from "../utils/token.ts";

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export async function startSession(sessions: SessionRepository, userId: string): Promise<string> {
  const token = newToken();
  await sessions.createSession(hashToken(token), userId, new Date(Date.now() + SESSION_LIFETIME_MS));
  return token;
}

export const sessionUser = (sessions: SessionRepository, token: string) => sessions.findSessionUser(hashToken(token));

export const endSession = (sessions: SessionRepository, token: string) => sessions.deleteSession(hashToken(token));
