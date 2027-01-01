// #file google
// Decides which account a Google identity belongs to.
import type { OAuthUserStore } from "../repositories/oauth.repository.types.ts";
import type { User } from "../repositories/repository.types.ts";
import type { GoogleIdentity } from "./google.provider.ts";
import { accountFor } from "./proven-email.service.ts";

export async function signInWithGoogle(store: OAuthUserStore, identity: GoogleIdentity): Promise<User> {
  const known = await store.findUserByOAuth("google", identity.subject);
  if (known) return known;

  // Google has checked this email, so the account with it belongs to this person.
  const user = await accountFor(store, identity.email);
  await store.linkOAuth("google", identity.subject, user.id);
  return user;
}
