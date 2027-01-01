import { __MANY___TABLE } from "../models/__one__.model.ts";
import { database } from "./database.ts";
import type { __One__, __One__Store } from "./__one__.types.ts";

// The only column names ever written into a query.
const FIELDS = [
  @each "__field__",
] as const;
const COLUMNS = ["id", ...FIELDS].map((name) => `"${name}"`).join(", ");

export function __camel__Repository(): __One__Store {
  let ready: Promise<unknown> | undefined;

  // The table is created the first time it is needed. The lock stops two copies of the app doing it at once.
  async function rows(sql: string, values: unknown[]): Promise<__One__[]> {
    ready ??= database()
      .query(`SELECT pg_advisory_xact_lock(727274); ${__MANY___TABLE}`)
      .catch((error) => {
        ready = undefined;
        throw error;
      });
    await ready;
    return (await database().query(sql, values)).rows;
  }

  const find = async (userId: string, id: string) =>
    (await rows(`SELECT ${COLUMNS} FROM __many__ WHERE id = $1 AND user_id = $2`, [id, userId]))[0] ?? null;

  return {
    list: (userId) => rows(`SELECT ${COLUMNS} FROM __many__ WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`, [userId]),
    find,
    async create(userId, input) {
      const columns = FIELDS.map((name) => `"${name}"`).join(", ");
      const marks = FIELDS.map((_, index) => `$${index + 2}`).join(", ");
      const values = [userId, ...FIELDS.map((name) => input[name])];
      return (await rows(`INSERT INTO __many__ (user_id, ${columns}) VALUES ($1, ${marks}) RETURNING ${COLUMNS}`, values))[0];
    },
    async update(userId, id, changes) {
      const changed = FIELDS.filter((name) => changes[name] !== undefined);
      const sets = changed.map((name, index) => `"${name}" = $${index + 3}`).join(", ");
      const values = [id, userId, ...changed.map((name) => changes[name])];
      return (await rows(`UPDATE __many__ SET ${sets} WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`, values))[0] ?? null;
    },
    remove: async (userId, id) =>
      (await rows("DELETE FROM __many__ WHERE id = $1 AND user_id = $2 RETURNING id", [id, userId])).length > 0,
  };
}
