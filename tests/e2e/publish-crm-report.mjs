// Build a small public snapshot from four completed cloud-crm reports. Do not copy raw exchanges.
import assert from "node:assert/strict";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2];
assert.ok(
  dir,
  "Pass the directory containing the four <framework>-<database>.json files.",
);
let plans;
const targets = [];
for (const framework of ["express", "fastapi"]) {
  for (const database of ["postgres", "mongodb"]) {
    const r = JSON.parse(
      readFileSync(join(dir, `${framework}-${database}.json`), "utf8"),
    );
    assert.ok(
      r.framework === framework &&
        r.database === database &&
        r.databaseRemoved &&
        r.completed,
    );
    for (const steps of [r.checks, r.playground]) {
      assert.ok(
        steps?.length && steps.every((s) => s.passed === true && !s.skipped),
      );
    }
    const names = {
      journey: r.checks.map((s) => s.label),
      playground: r.playground.map((s) => s.label),
    };
    if (plans) assert.deepEqual(names, plans);
    else plans = names;
    if (framework === "express" && database === "postgres") {
      assert.ok(r.graphql?.checks?.length && r.graphql.requests.POST > 0, "Missing GraphQL parity run");
    }
    targets.push({
      framework,
      database,
      finishedAt: r.finishedAt,
      requests: r.requests,
      playgroundRequests: r.playground.reduce((sum, s) => sum + s.requests, 0),
      elapsedMs: r.elapsedMs,
      peakConcurrency: r.peakConcurrency,
      counts: r.counts,
      danglingLinks: r.danglingLinks,
      graphql: r.graphql ?? null,
    });
  }
}
const path = fileURLToPath(
  new URL("../../landing/lib/crm-verification.json", import.meta.url),
);
writeFileSync(
  `${path}.tmp`,
  JSON.stringify({ plans, targets }, null, 2) + "\n",
);
renameSync(`${path}.tmp`, path);
