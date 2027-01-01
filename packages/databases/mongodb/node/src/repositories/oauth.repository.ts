// #file google
import { type Db, ObjectId } from "mongodb";
import type { OAuthAccountDoc } from "../models/oauth-account.model.ts";
import type { UserDoc } from "../models/user.model.ts";
import type { OAuthRepository } from "./repository.types.ts";
import { toUser } from "./user.repository.ts";

export function oauthRepository(db: Db): OAuthRepository {
  const accounts = db.collection<OAuthAccountDoc>("oauthAccounts");
  const users = db.collection<UserDoc>("users");
  return {
    async findUserByOAuth(provider, subject) {
      const account = await accounts.findOne({ _id: `${provider}:${subject}` });
      const user = account && (await users.findOne({ _id: account.userId }));
      return user && toUser(user);
    },
    async linkOAuth(provider, subject, userId) {
      await accounts.updateOne(
        { _id: `${provider}:${subject}` },
        { $setOnInsert: { userId: new ObjectId(userId) } },
        { upsert: true },
      );
    },
  };
}
