import type { PasswordRepository, User } from "../repositories/repository.types.ts";
import { HttpError } from "../utils/http-error.ts";
import { hashPassword, verifyPassword } from "../utils/password.ts";

// Verified when the email is unknown, so both failures take the same time.
const decoy = await hashPassword("no-such-account");

export async function register(users: PasswordRepository, email: string, password: string): Promise<User> {
  const user = await users.createUserWithPassword(email, await hashPassword(password));
  if (!user) throw new HttpError(409, "That email is already registered.");
  return user;
}

export async function authenticate(users: PasswordRepository, email: string, password: string): Promise<User> {
  const found = await users.findCredentials(email);
  const matches = await verifyPassword(password, found?.passwordHash ?? decoy);
  if (!found || !matches) throw new HttpError(401, "Wrong email or password.");
  return { id: found.id, email: found.email, verified: found.verified };
}
