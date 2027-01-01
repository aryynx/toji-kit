// One pool shared by the resources added with "tojikit add resource". It connects on first use.
import pg from "pg";

let pool: pg.Pool | undefined;

export function database(): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, allowExitOnIdle: true });
    pool.on("error", (error) => console.error("Database connection lost:", error.message));
  }
  return pool;
}
