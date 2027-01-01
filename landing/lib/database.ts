// Server only: a read-only look inside the local development databases.
import { MongoClient } from "mongodb";
import pg from "pg";
import type { Target } from "./backend";

export interface Table {
  name: string;
  rows: Record<string, string>[];
}

// Matches the docker compose files the generator writes.
const databases: Record<Target, string> = {
  "express-postgres": "postgres://tojikit:tojikit@127.0.0.1:5432/app",
  "express-mongodb": "mongodb://tojikit:tojikit@127.0.0.1:27017/app?authSource=admin",
  "fastapi-postgres": "postgres://tojikit:tojikit@127.0.0.1:5433/app",
  "fastapi-mongodb": "mongodb://tojikit:tojikit@127.0.0.1:27018/app?authSource=admin",
  "fastify-postgres": "postgres://tojikit:tojikit@127.0.0.1:5434/app",
  "fastify-mongodb": "mongodb://tojikit:tojikit@127.0.0.1:27019/app?authSource=admin",
  "elysia-postgres": "postgres://tojikit:tojikit@127.0.0.1:5435/app",
  "elysia-mongodb": "mongodb://tojikit:tojikit@127.0.0.1:27020/app?authSource=admin",
};

const LIMIT = 10;

// Everything sensitive is stored hashed. Long hashes are shortened to keep rows readable.
function show(value: unknown): string {
  const text = value instanceof Date ? value.toISOString() : String(value);
  return text.length > 44 ? `${text.slice(0, 44)}…` : text;
}

const tidy = (row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key, show(value)]));

async function postgres(url: string): Promise<Table[]> {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 3000 });
  await client.connect();
  try {
    const queries = {
      users: "SELECT * FROM users ORDER BY created_at DESC",
      password_credentials: "SELECT * FROM password_credentials ORDER BY user_id DESC",
      oauth_accounts: "SELECT * FROM oauth_accounts ORDER BY user_id DESC",
      admins: "SELECT * FROM admins ORDER BY granted_at DESC",
      sessions: "SELECT * FROM sessions ORDER BY expires_at DESC",
      email_tokens: "SELECT * FROM email_tokens ORDER BY expires_at DESC",
      rate_limits: "SELECT * FROM rate_limits ORDER BY reset_at DESC",
    };
    const tables: Table[] = [];
    for (const [name, query] of Object.entries(queries)) {
      const { rows } = await client.query(`${query} LIMIT ${LIMIT}`);
      tables.push({ name, rows: rows.map(tidy) });
    }
    return tables;
  } finally {
    await client.end();
  }
}

async function mongodb(url: string): Promise<Table[]> {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 3000 });
  try {
    await client.connect();
    const tables: Table[] = [];
    for (const name of ["users", "passwordCredentials", "oauthAccounts", "admins", "sessions", "emailTokens", "rateLimits"]) {
      const documents = await client.db().collection(name).find().sort({ _id: -1 }).limit(LIMIT).toArray();
      tables.push({ name, rows: documents.map(tidy) });
    }
    return tables;
  } finally {
    await client.close();
  }
}

export function readDatabase(target: Target): Promise<Table[]> {
  // A real database in .env.local (Neon, Atlas) replaces the local one.
  const real = target.endsWith("postgres") ? process.env.POSTGRES_URL : process.env.MONGODB_URL;
  const url = real || databases[target];
  return url.startsWith("postgres") ? postgres(url) : mongodb(url);
}
