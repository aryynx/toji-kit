// #file google
// Decides which account a Google identity belongs to.
import type { OAuthUserStore } from "../repositories/oauth.repository.types.ts";
import type { User } from "../repositories/repository.types.ts";
import type { GoogleIdentity } from "./google.provider.ts";

export type GoogleResult = { user: User } | { error: "login_to_link" };

export async function signInWithGoogle(
  store: OAuthUserStore,
  identity: GoogleIdentity,
  loggedIn: User | null,
): Promise<GoogleResult> {
  const known = await store.findUserByOAuth("google", identity.subject);
  if (known) return { user: known };

  const existing = await store.findUserByEmail(identity.email);
  // A matching email is not proof of owning the account: someone else may have registered it
  // first. Link only when its owner is already logged in.
  if (existing && loggedIn?.id !== existing.id) return { error: "login_to_link" };

  const user = existing ?? (await store.createUser(identity.email));
  if (!user) return { error: "login_to_link" };
  await store.linkOAuth("google", identity.subject, user.id);
  return { user: { id: user.id, email: user.email } };
}
