// Starts a generated CRM app against a real database and checks links, filters, pages and ownership.
//   node tests/e2e/crm.mjs <app folder>      with DATABASE_URL and SMTP_URL set
// It creates accounts and records, so point it at a test database.
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { verifyGraphql } from "./graphql-crm.mjs";

const cwd = resolve(process.argv[2]);
if (!process.env.DATABASE_URL || !process.env.SMTP_URL)
  throw new Error(
    "Set DATABASE_URL and SMTP_URL for the disposable test environment.",
  );
const port = Number(process.env.PORT ?? 4399);
const node = existsSync(join(cwd, "package.json"));
const python = join(
  cwd,
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const env = {
  ...process.env,
  PORT: String(port),
  HOST: "127.0.0.1",
  APP_ENV: "development",
  GOOGLE_CLIENT_ID: "test",
  GOOGLE_CLIENT_SECRET: "test",
};
const child = node
  ? spawn(process.execPath, ["src/server.ts"], { cwd, env })
  : spawn(python, ["-m", "app"], { cwd, env });
let log = "";
child.stderr.on("data", (data) => (log += data));
child.stdout.on("data", (data) => (log += data));

const url = `http://127.0.0.1:${port}`;
const failed = [];
const checks = [];
const requests = { GET: 0, POST: 0, PATCH: 0, DELETE: 0 };
let inFlight = 0,
  peakConcurrency = 0,
  completed = false;
let started;
let elapsedMs = 0;
let playground;
let graphql;
const check = (label, ok, got) => {
  checks.push({ label, passed: Boolean(ok) });
  if (!ok) failed.push(`${label} (${got})`);
};

try {
  for (
    let i = 0;
    !(await fetch(`${url}/health`).then(
      (r) => r.ok,
      () => false,
    ));
    i++
  ) {
    if (i > 120 || child.exitCode !== null)
      throw new Error("The app did not start.");
    await new Promise((done) => setTimeout(done, 500));
  }
  started = performance.now();
  const call = async (method, path, cookie = "", body) => {
    requests[method]++;
    peakConcurrency = Math.max(peakConcurrency, ++inFlight);
    try {
      const response = await fetch(url + path, {
        method,
        signal: AbortSignal.timeout(15000),
        headers: {
          cookie,
          "content-type": "application/json",
          "x-csrf-protection": "1",
        },
        body: body && JSON.stringify(body),
      });
      const text = await response.text();
      return {
        status: response.status,
        data: text ? JSON.parse(text) : null,
        cookie: response.headers.get("set-cookie")?.split(";")[0],
      };
    } finally {
      inFlight--;
    }
  };
  const user = async (who) => {
    const reply = await call("POST", "/auth/register", "", {
      email: `crm-${who}-${Date.now()}@example.test`,
      password: "correct-horse-9",
    });
    if (reply.status !== 201 || !reply.cookie)
      throw new Error(
        `Register ${who}: HTTP ${reply.status}, expected a session.`,
      );
    return reply.cookie;
  };

  const a = await user("a"),
    b = await user("b");
  const make = async (path, cookie, data) =>
    await call("POST", path, cookie, data);
  const company = (await make("/companies", a, { name: "Acme" })).data.company;
  check(
    "optional fields are null",
    company.website === null && company.industry === null,
    JSON.stringify(company),
  );
  const contact = (
    await make("/contacts", a, { name: "Ann", company_id: company.id })
  ).data.contact;
  check("link own", contact.company_id === company.id, contact.company_id);
  const stolen = await make("/contacts", b, {
    name: "Eve",
    company_id: company.id,
  });
  check("cannot link another's", stolen.status === 400, stolen.status);
  const mine = (await make("/contacts", b, { name: "Bob" })).data.contact;
  const moved = await call("PATCH", `/contacts/${mine.id}`, b, {
    company_id: company.id,
  });
  check("cannot relink to another's", moved.status === 400, moved.status);
  check(
    "missing link",
    (
      await make("/contacts", a, {
        name: "X",
        company_id: "00000000-0000-4000-8000-000000000000",
      })
    ).status === 400,
    "status",
  );
  const deal = (
    await make("/deals", a, {
      title: "Big",
      value: 10,
      stage: "lead",
      company_id: company.id,
      contact_id: contact.id,
    })
  ).data.deal;
  await make("/deals", a, { title: "Small", value: 1, stage: "won" });
  check(
    "bad choice",
    (await make("/deals", a, { title: "t", value: 1, stage: "maybe" }))
      .status === 400,
    "status",
  );
  check(
    "filter choice",
    (await call("GET", "/deals?stage=won", a)).data.deals
      .map((d) => d.title)
      .join() === "Small",
    "filter",
  );
  check(
    "filter link",
    (await call("GET", `/deals?company_id=${company.id}`, a)).data.deals
      .map((d) => d.title)
      .join() === "Big",
    "filter",
  );
  check(
    "filter is per user",
    (await call("GET", `/deals?company_id=${company.id}`, b)).data.deals
      .length === 0,
    "filter",
  );
  check(
    "unknown filter",
    (await call("GET", "/deals?user_id=1", a)).status === 400,
    "status",
  );
  const note = await make("/activities", a, {
    kind: "call",
    note: "Rang",
    done: false,
    deal_id: deal.id,
    contact_id: contact.id,
  });
  check("activity", note.status === 201, note.status);
  for (let i = 0; i < 5; i++) await make("/companies", a, { name: `C${i}` });
  const seen = [];
  let after = "";
  for (let i = 0; i < 10; i++) {
    const page = (await call("GET", `/companies?limit=2${after}`, a)).data;
    seen.push(...page.companies.map((c) => c.name));
    if (!page.next) break;
    after = `&after=${page.next}`;
  }
  check("pages", seen.join() === "C4,C3,C2,C1,C0,Acme", seen.join());
  check(
    "another's cursor",
    (await call("GET", `/companies?after=${company.id}`, b)).data.companies
      .length === 0,
    "cursor",
  );
  const writes = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      make("/contacts", a, { name: `Batch ${i}`, company_id: company.id }),
    ),
  );
  check(
    "eight concurrent contacts created",
    writes.every((r) => r.status === 201),
    writes.map((r) => r.status),
  );
  const linked = (await call("GET", `/contacts?company_id=${company.id}`, a))
    .data.contacts;
  check(
    "all concurrent writes persisted once",
    linked.length === 9 && new Set(linked.map((c) => c.id)).size === 9,
    linked.length,
  );
  const updates = await Promise.all(
    [{ website: "example.test" }, { industry: "Software" }].map((changes) =>
      call("PATCH", `/companies/${company.id}`, a, changes),
    ),
  );
  const patched = (await call("GET", `/companies/${company.id}`, a)).data
    .company;
  check(
    "concurrent patches preserve both changes",
    updates.every((r) => r.status === 200) &&
      patched.website === "example.test" &&
      patched.industry === "Software",
    updates.map((r) => r.status),
  );
  for (const limit of ["0", "101"]) {
    const bad = await call("GET", `/contacts?limit=${limit}`, a);
    check(`reject limit ${limit}`, bad.status === 400, bad.status);
  }
  check(
    "delete company",
    (await call("DELETE", `/companies/${company.id}`, a)).status === 204,
    "status",
  );
  const left = (await call("GET", `/contacts/${contact.id}`, a)).data.contact;
  check(
    "contact kept, link emptied",
    left?.company_id === null,
    JSON.stringify(left),
  );
  const survivors = (await call("GET", "/contacts", a)).data.contacts;
  check(
    "deletion clears every linked contact without deleting it",
    survivors.length === 9 && survivors.every((c) => c.company_id === null),
    survivors.length,
  );
  check(
    "delete contact",
    (await call("DELETE", `/contacts/${contact.id}`, a)).status === 204,
    "status",
  );
  const after2 = (await call("GET", `/deals/${deal.id}`, a)).data.deal;
  check(
    "deal kept, links emptied",
    after2?.contact_id === null && after2?.company_id === null,
    JSON.stringify(after2),
  );
  const act = (await call("GET", `/activities/${note.data.activity.id}`, a))
    .data.activity;
  check(
    "activity keeps its other link",
    act.contact_id === null && act.deal_id === deal.id,
    JSON.stringify(act),
  );
  // Exercise every route with a live store. Delete only the records created by this loop.
  for (const [plural, key, initial, changes] of [
    [
      "companies",
      "company",
      { name: "Pilot", website: "example.test" },
      { website: null },
    ],
    ["contacts", "contact", { name: "Pat" }, { phone: "555-0101" }],
    [
      "deals",
      "deal",
      { title: "Renewal", value: 0, stage: "lead" },
      { value: 12.5, stage: "won" },
    ],
    [
      "activities",
      "activity",
      { kind: "task", note: "Follow up", done: false },
      { done: true },
    ],
  ]) {
    const base = `/${plural}`;
    const created = await make(base, a, initial);
    const id = created.data?.[key]?.id;
    check(
      `${plural}: create`,
      created.status === 201 && Boolean(id),
      created.status,
    );
    if (!id) throw new Error(`Missing id after ${plural} create`);
    const path = `${base}/${id}`;
    check(
      `${plural}: listed by owner`,
      (await call("GET", base, a)).data[plural].some((item) => item.id === id),
      "list",
    );
    const changed = await call("PATCH", path, a, changes);
    check(`${plural}: patch`, changed.status === 200, changed.status);
    const rejected = await call("PATCH", path, a, { unknown_field: "invalid" });
    check(
      `${plural}: unknown field rejected`,
      rejected.status === 400,
      rejected.status,
    );
    const stored = (await call("GET", path, a)).data?.[key];
    check(
      `${plural}: read back persisted edits`,
      stored?.id === id &&
        Object.entries({ ...initial, ...changes }).every(
          ([field, value]) => stored[field] === value,
        ),
      "read",
    );
    check(
      `${plural}: owner can delete`,
      (await call("DELETE", path, a)).status === 204,
      "delete",
    );
    check(
      `${plural}: deleted record stays absent`,
      (await call("GET", path, a)).status === 404,
      "read",
    );
  }
  completed = true;
  elapsedMs = Math.round(performance.now() - started);
  if (process.env.CRM_VERIFY_GRAPHQL === "1") {
    const before = { ...requests };
    const labels = await verifyGraphql(call, a, b);
    const traffic = Object.fromEntries(Object.keys(requests).map(method => [method, requests[method] - before[method]]));
    graphql = { checks: labels, requests: traffic };
    Object.assign(requests, before);
    console.log(`GraphQL/REST parity: ${labels.length} passed; requests: ${JSON.stringify(traffic)}`);
  }
  if (process.env.CRM_PLAYGROUND_TARGET) {
    // Route the selected playground target to this process's isolated app.
    const { targets } = await import("../../landing/lib/backend.ts");
    const { runSuite } = await import("../../landing/lib/checks.ts");
    const target = process.env.CRM_PLAYGROUND_TARGET;
    if (!Object.hasOwn(targets, target))
      throw new Error("Unknown playground target");
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input, options) => {
      const address = new URL(input instanceof Request ? input.url : input);
      if (address.origin === targets[target])
        return originalFetch(url + address.pathname + address.search, options);
      if (address.origin === "http://127.0.0.1:8025" && !options?.method)
        return originalFetch(input, options);
      throw new Error(
        "Unexpected destination outside isolated playground run.",
      );
    };
    let live;
    try {
      live = await runSuite(target, "all");
    } finally {
      globalThis.fetch = originalFetch;
    }
    playground = live.map((result) => ({
      label: result.title,
      passed: result.passed,
      skipped: result.status === "skipped",
      requests: result.exchanges.length,
    }));
    for (const result of live.filter((r) => r.status === "failed"))
      failed.push(`Playground: ${result.title}: ${result.note}`);
    console.log(
      `Playground: ${live.length} planned, ${live.filter((r) => r.passed).length} passed, ${live.filter((r) => r.status === "skipped").length} skipped`,
    );
    if (live.some((r) => r.status === "skipped") && !failed.length)
      failed.push("Incomplete playground run.");
  }
} catch (error) {
  failed.push(error.message);
  console.error(
    log
      .slice(-2000)
      .replace(/(postgres(ql)?|mongodb(\+srv)?|smtps?):\/\/\S+/g, "<address>"),
  );
} finally {
  child.kill();
}
if (process.env.CRM_REPORT_PATH) {
  writeFileSync(
    process.env.CRM_REPORT_PATH,
    JSON.stringify(
      {
        finishedAt: new Date().toISOString(),
        completed,
        checks,
        requests,
        peakConcurrency,
        elapsedMs:
          elapsedMs ||
          (started === undefined ? 0 : Math.round(performance.now() - started)),
        playground,
        graphql,
      },
      null,
      2,
    ) + "\n",
  );
}
console.log(
  `CRM journey: ${checks.filter((check) => check.passed).length}/${checks.length} passed; requests: ${JSON.stringify(requests)}, peak ${peakConcurrency}`,
);
if (failed.length) {
  console.error(`FAILED: ${failed.join("; ")}`);
  process.exit(1);
}
