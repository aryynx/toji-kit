import { type Db, ObjectId } from "mongodb";
import type { UserDoc } from "../models/user.model.ts";
import type { UserRepository } from "./repository.types.ts";

export function userRepository(db: Db): UserRepository {
  const users = db.collection<UserDoc>("users");
  return {
    async createUser(email, passwordHash) {
      try {
        const { insertedId } = await users.insertOne({ email, passwordHash, createdAt: new Date() });
        return { id: insertedId.toHexString(), email };
      } catch (error) {
        if ((error as { code?: number }).code === 11000) return null;
        throw error;
      }
    },
    async findUserByEmail(email) {
      const user = await users.findOne({ email: { $eq: email } });
      return user && { id: user._id.toHexString(), email: user.email, passwordHash: user.passwordHash };
    },
    async updatePassword(userId, passwordHash) {
      await users.updateOne({ _id: new ObjectId(userId) }, { $set: { passwordHash } });
    },
  };
}
