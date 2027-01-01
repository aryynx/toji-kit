import type { Collection, ObjectId } from "mongodb";

export type SessionDoc = { _id: string; userId: ObjectId; expiresAt: Date };

export async function indexSessions(sessions: Collection<SessionDoc>) {
  await sessions.createIndex({ userId: 1 });
  // MongoDB removes expired documents by itself.
  await sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}
