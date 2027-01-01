// What the app needs from a database, split so each part of the app depends only on what it uses.
export type User = { id: string; email: string };
export type StoredUser = User & { passwordHash: string }; // #email-password

export interface UserRepository {
  findUserByEmail(email: string): Promise<User | null>;
  /** Returns null when the email is already registered. */
  createUser(email: string): Promise<User | null>;
}

// #if email-password
export interface PasswordRepository {
  /** Returns null when the email is already registered. */
  createUserWithPassword(email: string, passwordHash: string): Promise<User | null>;
  findCredentials(email: string): Promise<StoredUser | null>;
  /** Adds a password to an account, or replaces it. */
  setPassword(userId: string, passwordHash: string): Promise<void>;
}

export interface ResetTokenRepository {
  createResetToken(tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  /** Removes the token and returns its user, so each token works once. */
  takeResetToken(tokenHash: string): Promise<string | null>;
}
// #endif

// #if google
export interface OAuthRepository {
  findUserByOAuth(provider: string, subject: string): Promise<User | null>;
  linkOAuth(provider: string, subject: string, userId: string): Promise<void>;
}
// #endif

export interface SessionRepository {
  createSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void>;
  /** Returns null for unknown or expired sessions. */
  findSessionUser(tokenHash: string): Promise<User | null>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteUserSessions(userId: string): Promise<void>;
}

export interface RateLimitRepository {
  /** Counts one attempt. Shared by every copy of the app. */
  hit(key: string, windowMs: number): Promise<{ count: number; resetAt: Date }>;
}

/** Everything one database adapter provides. */
export interface Repository
  extends UserRepository,
    PasswordRepository, // #email-password
    ResetTokenRepository, // #email-password
    OAuthRepository, // #google
    SessionRepository,
    RateLimitRepository {
  /** Creates tables or indexes. Safe to run on every start. */
  init(): Promise<void>;
  close(): Promise<void>;
}
