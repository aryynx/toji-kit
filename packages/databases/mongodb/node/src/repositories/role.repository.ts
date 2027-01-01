import { type Db, ObjectId } from "mongodb";
import type { RoleRepository } from "./repository.types.ts";

export function roleRepository(db: Db): RoleRepository {
  // One document for each admin, with the user's id as its own.
  const admins = db.collection<{ _id: ObjectId; grantedAt?: Date }>("admins");
  return {
    isAdmin: async (userId) => Boolean(await admins.findOne({ _id: new ObjectId(userId) })),
    async grantAdmin(userId) {
      await admins.updateOne({ _id: new ObjectId(userId) }, { $setOnInsert: { grantedAt: new Date() } }, { upsert: true });
    },
    async revokeAdmin(userId) {
      await admins.deleteOne({ _id: new ObjectId(userId) });
    },
  };
}
