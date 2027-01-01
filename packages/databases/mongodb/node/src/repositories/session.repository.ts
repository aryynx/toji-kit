import { type Db, ObjectId } from "mongodb";
import type { SessionDoc } from "../models/session.model.ts";
import type { UserDoc } from "../models/user.model.ts";
import type { SessionRepository } from "./repository.types.ts";
import { toUser } from "./user.repository.ts";

export function sessionRepository(db: Db): SessionRepository {
  const users = db.collection<UserDoc>("users");
  const sessions = db.collection<SessionDoc>("sessions");
  return {
    async createSession(tokenHash, userId, expiresAt) {
      await sessions.insertOne({ _id: tokenHash, userId: new ObjectId(userId), expiresAt });
    },
    async findSessionUser(tokenHash) {
      const session = await sessions.findOne({ _id: tokenHash, expiresAt: { $gt: new Date() } });
      const user = session && (await users.findOne({ _id: session.userId }));
      return user && toUser(user);
    },
    async deleteSession(tokenHash) {
      await sessions.deleteOne({ _id: tokenHash });
    },
    async deleteUserSessions(userId) {
      await sessions.deleteMany({ userId: new ObjectId(userId) });
    },
  };
}
