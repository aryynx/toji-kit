import { type Db, ObjectId, type WithId } from "mongodb";
import type { UserDoc } from "../models/user.model.ts";
import type { User, UserRepository } from "./repository.types.ts";

export const toUser = (user: WithId<UserDoc>): User => ({
  id: user._id.toHexString(),
  email: user.email,
  verified: Boolean(user.verified),
});

export function userRepository(db: Db): UserRepository {
  const users = db.collection<UserDoc>("users");
  const markEmailVerified = async (userId: string) => {
    await users.updateOne({ _id: new ObjectId(userId) }, { $set: { verified: true } });
  };

  return {
    async findUserByEmail(email) {
      const user = await users.findOne({ email: { $eq: email } });
      return user && toUser(user);
    },
    async createUser(email) {
      try {
        const { insertedId } = await users.insertOne({ email, verified: false, createdAt: new Date() });
        return { id: insertedId.toHexString(), email, verified: false };
      } catch (error) {
        if ((error as { code?: number }).code === 11000) return null;
        throw error;
      }
    },
    markEmailVerified, // #email-password
    // #if google|magic-link
    async claimAccount(userId) {
      const id = new ObjectId(userId);
      if (!(await users.findOne({ _id: id, verified: { $ne: true } }))) return;
      // Removed first and marked last: if this stops halfway, the next sign-in does it again.
      await db.collection<{ _id: ObjectId }>("passwordCredentials").deleteOne({ _id: id }); // #email-password
      await db.collection("emailTokens").deleteMany({ subject: userId }); // #email-password
      await db.collection("sessions").deleteMany({ userId: id });
      await markEmailVerified(userId);
    },
    // #endif
  };
}
