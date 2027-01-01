import type { Db } from "mongodb";
import type { UserDoc } from "../models/user.model.ts";
import type { UserRepository } from "./repository.types.ts";

export function userRepository(db: Db): UserRepository {
  const users = db.collection<UserDoc>("users");
  return {
    async findUserByEmail(email) {
      const user = await users.findOne({ email: { $eq: email } });
      return user && { id: user._id.toHexString(), email: user.email };
    },
    async createUser(email) {
      try {
        const { insertedId } = await users.insertOne({ email, createdAt: new Date() });
        return { id: insertedId.toHexString(), email };
      } catch (error) {
        if ((error as { code?: number }).code === 11000) return null;
        throw error;
      }
    },
  };
}
