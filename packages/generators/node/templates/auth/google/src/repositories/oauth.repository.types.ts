// #file google
import type { OAuthRepository, UserRepository } from "./repository.types.ts";

/** What Google sign-in needs from a database. It knows nothing about passwords. */
export interface OAuthUserStore extends OAuthRepository, UserRepository {}
