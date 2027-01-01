// #file google|magic-link
import type { User, UserRepository } from "../repositories/repository.types.ts";

/** The account for someone who has just proved this email is theirs, made now if there is none. */
export async function accountFor(store: UserRepository, email: string): Promise<User> {
  const user =
    (await store.findUserByEmail(email)) ??
    (await store.createUser(email)) ??
    (await store.findUserByEmail(email));
  if (!user) throw new Error("Could not create the account.");
  await store.claimAccount(user.id);
  return { id: user.id, email: user.email, verified: true };
}
