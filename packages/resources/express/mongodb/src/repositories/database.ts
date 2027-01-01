// One client shared by the resources added with "tojikit add resource". It connects on first use.
import { type Db, MongoClient } from "mongodb";

let db: Db | undefined;

export function database(): Db {
  if (!db) {
    const client = new MongoClient(process.env.DATABASE_URL ?? "", { serverSelectionTimeoutMS: 5000 });
    // "test" is the driver's name for "none given".
    db = client.db(client.options.dbName === "test" ? "app" : client.options.dbName);
  }
  return db;
}
