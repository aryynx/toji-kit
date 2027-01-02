import type { Collection } from "mongodb";
import type { __One__Input } from "../repositories/__one__.types.ts";

export type __One__Doc = __One__Input & { _id: string; userId: string; createdAt: Date };

export const index__Many__ = (__many__: Collection<__One__Doc>) =>
  __many__.createIndexes([
    { key: { userId: 1, createdAt: -1, _id: -1 } },
    @filter { key: { userId: 1, __field__: 1, createdAt: -1, _id: -1 } },
  ]);
