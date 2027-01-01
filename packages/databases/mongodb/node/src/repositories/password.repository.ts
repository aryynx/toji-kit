// #file email-password
import { type Db, ObjectId } from "mongodb";
import type { PasswordDoc } from "../models/password.model.ts";
import type { PasswordRepository } from "./repository.types.ts";
import { userRepository } from "./user.repository.ts";

export function passwordRepository(db: Db): PasswordRepository {
  const passwords = db.collection<PasswordDoc>("passwordCredentials");
  const users = userRepository(db);

  async function setPassword(userId: string, passwordHash: string) {
    await passwords.updateOne({ _id: new ObjectId(userId) }, { $set: { passwordHash } }, { upsert: true });
  }

  return {
    setPassword,
    async createUserWithPassword(email, passwordHash) {
      const user = await users.createUser(email);
      // If this write is lost, "forgot password" sets the password again.
      if (user) await setPassword(user.id, passwordHash);
      return user;
    },
    async findCredentials(email) {
      const user = await users.findUserByEmail(email);
      const found = user && (await passwords.findOne({ _id: new ObjectId(user.id) }));
      return user && found ? { ...user, passwordHash: found.passwordHash } : null;
    },
  };
}
