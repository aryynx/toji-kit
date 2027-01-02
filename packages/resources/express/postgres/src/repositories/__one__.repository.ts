import { __MANY___TABLE } from "../models/__one__.model.ts";
import { HttpError } from "../utils/http-error.ts";
import { database } from "./database.ts";
import type { __One__, __One__Store } from "./__one__.types.ts";

// The only column names ever written into a query.
const FIELDS = [
  @each "__field__",
] as const;
const FILTERS: readonly string[] = [
  @filter "__field__",
];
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
    try {
      return (await database().query(sql, values)).rows;
    } catch (error) {
      // A link to a record that is missing, or that belongs to someone else.
      if ((error as { code?: string }).code === "23503") throw new HttpError(400, "A linked record was not found.");
      throw error;
    }
  }

  const find = async (userId: string, id: string) =>
    (await rows(`SELECT ${COLUMNS} FROM __many__ WHERE id = $1 AND user_id = $2`, [id, userId]))[0] ?? null;

  return {
    list(userId, { limit, after, filters }) {
      const values: unknown[] = [userId];
      const add = (value: unknown) => `$${values.push(value)}`;
      const where = ["user_id = $1"];
      for (const name of FILTERS) {
        if (filters[name] !== undefined) where.push(`"${name}" = ${add(filters[name])}`);
      }
      // Starts right after the last item seen, so a late page costs the same as the first.
      if (after) where.push(`(created_at, id) < (SELECT created_at, id FROM __many__ WHERE id = ${add(after)} AND user_id = $1)`);
      const sql = `SELECT ${COLUMNS} FROM __many__ WHERE ${where.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT ${add(limit + 1)}`;
      return rows(sql, values);
    },
    find,
    async create(userId, input) {
      const columns = FIELDS.map((name) => `"${name}"`).join(", ");
      const marks = FIELDS.map((_, index) => `$${index + 2}`).join(", ");
      const values = [userId, ...FIELDS.map((name) => input[name] ?? null)];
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
