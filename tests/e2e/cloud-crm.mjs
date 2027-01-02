// Run from the repo root. Requires installed CRM apps named <framework>-<database> under appRoot.
// POSTGRES_URL or MONGODB_URL provisions a throwaway database. Never run the journey in the source DB.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { join, resolve } from "node:path";

const [appRoot, framework, database, reportPath] = process.argv.slice(2);
assert.ok(
  ["express", "fastapi"].includes(framework) &&
    ["postgres", "mongodb"].includes(database) &&
    appRoot &&
    reportPath,
  "Usage: node tests/e2e/cloud-crm.mjs <appRoot> <framework> <database> <report.json>",
);
assert.ok(process.env.SMTP_URL, "Configure a test mailbox with SMTP_URL.");
const name = `crm_${randomUUID().replaceAll("-", "")}`;
const pg = database === "postgres";
const url = new URL(process.env[pg ? "POSTGRES_URL" : "MONGODB_URL"]);
const require = createRequire(
  resolve(appRoot, `express-${database}`, "package.json"),
);
const app = resolve(appRoot, `${framework}-${database}`);
let admin,
  client,
  created = false;
let report;
try {
  if (pg) {
    const { Client } = require("pg");
    admin = new Client({ connectionString: url.href });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    created = true;
    url.pathname = `/${name}`;
    client = new Client({ connectionString: url.href });
    await client.connect();
    assert.equal(
      (await client.query("SELECT current_database() AS name")).rows[0].name,
      name,
    );
  } else {
    const { MongoClient } = require("mongodb");
    url.pathname = `/${name}`;
    client = new MongoClient(url.href, { serverSelectionTimeoutMS: 15000 });
    await client.connect();
    assert.equal((await client.db(name).listCollections().toArray()).length, 0);
    await client.db(name).createCollection("run_marker");
    created = true;
  }
  const listener = createServer();
  await new Promise((ok, fail) =>
    listener.once("error", fail).listen(0, "127.0.0.1", ok),
  );
  const { port } = listener.address();
  await new Promise((ok) => listener.close(ok));
  const live = process.argv.includes("--playground");
  const run = spawnSync(
    process.execPath,
    [
      ...(live ? ["--import", "tsx"] : []),
      join(import.meta.dirname, "crm.mjs"),
      app,
    ],
    {
      env: {
        ...process.env,
        DATABASE_URL: url.href,
        PORT: String(port),
        CRM_REPORT_PATH: reportPath,
        CRM_PLAYGROUND_TARGET: live ? `${framework}-${database}` : "",
        CRM_VERIFY_GRAPHQL: framework === "express" && pg ? "1" : "0",
      },
      stdio: "inherit",
      timeout: 600000,
    },
  );
  assert.equal(
    run.status,
    0,
    `CRM journey failed for ${framework}/${database}`,
  );
  const counts = {};
  for (const [table, expected] of Object.entries({
    companies: 5,
    contacts: 9,
    deals: 2,
    activities: 1,
  })) {
    counts[table] = pg
      ? Number(
          (await client.query(`SELECT count(*) FROM ${table}`)).rows[0].count,
        )
      : await client.db(name).collection(table).countDocuments({});
    assert.equal(counts[table], expected, table);
  }
  const danglingLinks = pg
    ? Number(
        (
          await client.query(
            "SELECT count(*) FROM contacts WHERE company_id IS NOT NULL",
          )
        ).rows[0].count,
      )
    : await client
        .db(name)
        .collection("contacts")
        .countDocuments({ company_id: { $ne: null } });
  assert.equal(danglingLinks, 0, "dangling contact links");
  report = {
    ...JSON.parse(readFileSync(reportPath, "utf8")),
    framework,
    database,
    counts,
    danglingLinks,
  };
} finally {
  if (pg) {
    try {
      await client?.end();
    } finally {
      try {
        if (created) await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      } finally {
        await admin?.end();
      }
    }
  } else {
    try {
      if (created) await client.db(name).dropDatabase();
    } finally {
      await client?.close();
    }
  }
}
writeFileSync(
  reportPath,
  JSON.stringify({ ...report, databaseRemoved: true }, null, 2) + "\n",
);
console.log(
  `${framework}/${database}: stored counts verified; isolated database removed.`,
);
