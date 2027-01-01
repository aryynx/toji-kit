// What the app needs from a database, split so each part of the app depends only on what it uses.
/** verified: this person has proved the email is theirs. */
export type User = { id: string; email: string; verified: boolean };
export type StoredUser = User & { passwordHash: string }; // #email-password

export interface UserRepository {
  findUserByEmail(email: string): Promise<User | null>;
  /** Returns null when the email is already registered. */
  createUser(email: string): Promise<User | null>;
  markEmailVerified(userId: string): Promise<void>; // #email-password
  /**
   * For someone who just proved they own the email. If the account was never verified, whoever made
   * it may be someone else, so its password and logins are removed. Marks it verified.
   */
  claimAccount(userId: string): Promise<void>; // #google|magic-link
}

// #if email-password
export interface PasswordRepository {
  /** Returns null when the email is already registered. */
  createUserWithPassword(email: string, passwordHash: string): Promise<User | null>;
  findCredentials(email: string): Promise<StoredUser | null>;
  /** Adds a password to an account, or replaces it. */
  setPassword(userId: string, passwordHash: string): Promise<void>;
}
// #endif

// #if email-password|magic-link
/** What a link sent by email may be used for. A token for one never works for another. */
export type EmailPurpose = "reset" | "verify" | "magic";

export interface EmailTokenRepository {
  createEmailToken(tokenHash: string, subject: string, purpose: EmailPurpose, expiresAt: Date): Promise<void>;
  /** Removes the token and returns who it was for (a user id or an email), so each token works once. */
  takeEmailToken(tokenHash: string, purpose: EmailPurpose): Promise<string | null>;
}
// #endif

// #if google
export interface OAuthRepository {
  findUserByOAuth(provider: string, subject: string): Promise<User | null>;
  linkOAuth(provider: string, subject: string, userId: string): Promise<void>;
}
// #endif

/** Who is an admin is kept apart from the accounts, so no account data can ever grant it. */
export interface RoleRepository {
  isAdmin(userId: string): Promise<boolean>;
  grantAdmin(userId: string): Promise<void>;
  revokeAdmin(userId: string): Promise<void>;
}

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
    EmailTokenRepository, // #email-password|magic-link
    OAuthRepository, // #google
    SessionRepository,
    RoleRepository,
    RateLimitRepository {
  /** Creates tables or indexes. Safe to run on every start. */
  init(): Promise<void>;
  close(): Promise<void>;
}
