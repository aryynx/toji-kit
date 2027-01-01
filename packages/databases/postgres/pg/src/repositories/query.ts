import type pg from "pg";

// Values are always passed as parameters, never built into the SQL text.
export function query(pool: pg.Pool) {
  return {
    first: async <T>(sql: string, values: unknown[]): Promise<T | null> =>
      ((await pool.query(sql, values)).rows[0] as T | undefined) ?? null,
    run: async (sql: string, values: unknown[] = []) => void (await pool.query(sql, values)),
  };
}

export type Query = ReturnType<typeof query>;
