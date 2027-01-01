// Giving and taking away the admin role. Only the make-admin command calls this: no web route does.
import type { RoleRepository, SessionRepository, User, UserRepository } from "../repositories/repository.types.ts";

type AdminStore = UserRepository & RoleRepository & SessionRepository;

async function account(repo: UserRepository, email: string): Promise<User> {
  const user = await repo.findUserByEmail(email.trim().toLowerCase());
  if (!user) throw new Error("No account has that email.");
  return user;
}

export async function makeAdmin(repo: AdminStore, email: string): Promise<void> {
  const user = await account(repo, email);
  // Anyone can sign up with an email that is not theirs. Only its owner can verify it.
  if (!user.verified) throw new Error("That account has not verified its email yet.");
  await repo.grantAdmin(user.id);
  // A login from before (perhaps a stolen one) must not turn into an admin login.
  await repo.deleteUserSessions(user.id);
}

export async function removeAdmin(repo: AdminStore, email: string): Promise<void> {
  const user = await account(repo, email);
  await repo.revokeAdmin(user.id);
}
