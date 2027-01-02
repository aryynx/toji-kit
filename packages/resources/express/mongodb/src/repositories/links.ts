// Which records point at which, so links stay owned and are emptied when their target is deleted.
import { HttpError } from "../utils/http-error.ts";
import { database } from "./database.ts";

const links = new Map<string, { collection: string; field: string }[]>();

export function link(target: string, collection: string, field: string): void {
  links.set(target, [...(links.get(target) ?? []), { collection, field }]);
}

/** Refuses a link to a record that is missing or that belongs to someone else. */
export async function owned(target: string, userId: string, id: string | null | undefined): Promise<void> {
  if (!id) return;
  const found = await database().collection<{ _id: string }>(target).findOne({ _id: id, userId }, { projection: { _id: 1 } });
  if (!found) throw new HttpError(400, "A linked record was not found.");
}

/** One update for each kind of record that links here, however many records there are. */
export async function unlink(target: string, userId: string, id: string): Promise<void> {
  await Promise.all(
    (links.get(target) ?? []).map(({ collection, field }) =>
      database().collection(collection).updateMany({ userId, [field]: id }, { $set: { [field]: null } }),
    ),
  );
}
