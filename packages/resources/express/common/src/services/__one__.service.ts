// Your rules about __many__ go here.
import type { __One__, __One__Input, __One__Query, __One__Store } from "../repositories/__one__.types.ts";
import { HttpError } from "../utils/http-error.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Someone else's __one__ looks the same as one that does not exist.
const missing = () => new HttpError(404, "Not found.");

function known(id: string): string {
  if (!UUID.test(id)) throw missing();
  return id;
}

export async function list__Many__(store: __One__Store, userId: string, query: __One__Query) {
  const found = await store.list(userId, query);
  const __many__ = found.slice(0, query.limit);
  return { __many__, next: found.length > query.limit ? __many__[__many__.length - 1].id : null };
}

export const create__One__ = (store: __One__Store, userId: string, input: __One__Input) => store.create(userId, input);

export async function get__One__(store: __One__Store, userId: string, id: string): Promise<__One__> {
  const found = await store.find(userId, known(id));
  if (!found) throw missing();
  return found;
}

export async function change__One__(store: __One__Store, userId: string, id: string, changes: Partial<__One__Input>): Promise<__One__> {
  const changed = await store.update(userId, known(id), changes);
  if (!changed) throw missing();
  return changed;
}

export async function delete__One__(store: __One__Store, userId: string, id: string): Promise<void> {
  if (!(await store.remove(userId, known(id)))) throw missing();
}
