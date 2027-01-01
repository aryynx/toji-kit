// What the app needs from a database, split so each part of the app depends only on what it uses.
export type User = { id: string; email: string };
export type StoredUser = User & { passwordHash: string };

export interface UserRepository {
  /** Returns null when the email is already registered. */
  createUser(email: string, passwordHash: string): Promise<User | null>;
  findUserByEmail(email: string): Promise<StoredUser | null>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
}

export interface SessionRepository {
  createSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  /** Returns null for unknown or expired sessions. */
  findSessionUser(tokenHash: string): Promise<User | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteUserSessions(userId: string): Promise<void>;
}

export interface ResetTokenRepository {
  createResetToken(tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  /** Removes the token and returns its user, so each token works once. */
  takeResetToken(tokenHash: string): Promise<string | null>;
}

export interface RateLimitRepository {
  /** Counts one attempt. Shared by every copy of the app. */
  hit(key: string, windowMs: number): Promise<{ count: number; resetAt: Date }>;
}

/** Everything one database adapter provides. */
export interface Repository extends UserRepository, SessionRepository, ResetTokenRepository, RateLimitRepository {
  /** Creates tables or indexes. Safe to run on every start. */
  init(): Promise<void>;
  close(): Promise<void>;
}
