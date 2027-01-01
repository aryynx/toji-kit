import { randomUUID } from "node:crypto";
import { index__Many__, type __One__Doc } from "../models/__one__.model.ts";
import { database } from "./database.ts";
import type { __One__, __One__Store } from "./__one__.types.ts";

const toItem = ({ _id, userId: _, createdAt: __, ...fields }: __One__Doc): __One__ => ({ id: _id, ...fields });

export function __camel__Repository(): __One__Store {
  let ready: Promise<unknown> | undefined;

  async function collection() {
    const __many__ = database().collection<__One__Doc>("__many__");
    ready ??= index__Many__(__many__).catch((error) => {
      ready = undefined;
      throw error;
    });
    await ready;
    return __many__;
  }

  return {
    async list(userId) {
      const found = await (await collection()).find({ userId }).sort({ createdAt: -1 }).limit(100).toArray();
      return found.map(toItem);
    },
    async find(userId, id) {
      const found = await (await collection()).findOne({ _id: id, userId });
      return found ? toItem(found) : null;
    },
    async create(userId, input) {
      const doc: __One__Doc = { ...input, _id: randomUUID(), userId, createdAt: new Date() };
      await (await collection()).insertOne(doc);
      return toItem(doc);
    },
    async update(userId, id, changes) {
      const changed = await (await collection()).findOneAndUpdate({ _id: id, userId }, { $set: changes }, { returnDocument: "after" });
      return changed ? toItem(changed) : null;
    },
    remove: async (userId, id) => (await (await collection()).deleteOne({ _id: id, userId })).deletedCount > 0,
  };
}
