import type { Collection } from "mongodb";

export type UserDoc = { email: string; passwordHash: string; createdAt: Date };

export async function indexUsers(users: Collection<UserDoc>) {
  await users.createIndex({ email: 1 }, { unique: true });
}
