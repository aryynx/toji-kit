import { randomUUID } from "node:crypto";
import { index__Many__, type __One__Doc } from "../models/__one__.model.ts";
import { database } from "./database.ts";
@if ref
import { link, owned, unlink } from "./links.ts";
@end
@if noref
import { unlink } from "./links.ts";
@end
import type { __One__, __One__Store } from "./__one__.types.ts";

const toItem = ({ _id, userId: _, createdAt: __, ...fields }: __One__Doc): __One__ => ({ id: _id, ...fields });

@if ref
@ref link("__target__", "__many__", "__field__");

@end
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
    async list(userId, { limit, after, filters }) {
      const __many__ = await collection();
      let before = {};
      if (after) {
        const last = await __many__.findOne({ _id: after, userId }, { projection: { createdAt: 1 } });
        if (!last) return [];
        // Starts right after the last item seen, so a late page costs the same as the first.
        before = { $or: [{ createdAt: { $lt: last.createdAt } }, { createdAt: last.createdAt, _id: { $lt: after } }] };
      }
      const found = await __many__.find({ ...filters, ...before, userId }).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).toArray();
      return found.map(toItem);
    },
    async find(userId, id) {
      const found = await (await collection()).findOne({ _id: id, userId });
      return found ? toItem(found) : null;
    },
    async create(userId, input) {
@if ref
      await Promise.all([
        @ref owned("__target__", userId, input.__field__),
      ]);
@end
      const doc: __One__Doc = {
        ...input,
        @optional __field__: input.__field__ ?? null,
        _id: randomUUID(),
        userId,
        createdAt: new Date(),
      };
      await (await collection()).insertOne(doc);
      return toItem(doc);
    },
    async update(userId, id, changes) {
@if ref
      await Promise.all([
        @ref owned("__target__", userId, changes.__field__),
      ]);
@end
      const changed = await (await collection()).findOneAndUpdate({ _id: id, userId }, { $set: changes }, { returnDocument: "after" });
      return changed ? toItem(changed) : null;
    },
    async remove(userId, id) {
      const gone = (await (await collection()).deleteOne({ _id: id, userId })).deletedCount > 0;
      if (gone) await unlink("__many__", userId, id);
      return gone;
    },
  };
}
