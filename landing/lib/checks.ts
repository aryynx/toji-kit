// Server only: all mutations use new throwaway identities.
import { randomBytes } from "node:crypto";
import { call, crmCall, crmCollections, isRecordId, type Resource, type Action, type Exchange, type Reply, type Target } from "./backend";

export interface CheckResult {
  title: string;
  status: "passed" | "failed" | "skipped";
  passed: boolean;
  note?: string;
  exchanges: Exchange[];
}

function newAccount(label: string) {
  return { email: `tojikit-${label}-${randomBytes(6).toString("hex")}@example.test`, password: randomBytes(12).toString("base64url") };
}

function explain(reply: Reply, expected: number): string | undefined {
  if (reply.status === expected) return;
  if (reply.status === 0) return String(reply.exchange.response.body);
  if (reply.status === 429) return "Too many attempts just now. Wait and run it again.";
  if (reply.status === 404 && reply.exchange.request.method === "POST" && reply.exchange.request.url.endsWith("/companies")) {
    return "POST /companies returned 404. Check that the selected app was generated with the CRM preset.";
  }
  return `Expected status ${expected}, got ${reply.status}.`;
}

type Outcome = { note?: string; exchanges: Exchange[] };
type Step = { title: string; run: () => Promise<Outcome>; after: Step[]; result?: CheckResult; condition?: () => string | undefined };
type Inspect = (reply: Reply) => string | undefined;

// Register the complete plan before making requests, including steps whose prerequisites may fail.
class Plan {
  steps: Step[] = [];
  readonly target: Target;
  constructor(target: Target) { this.target = target; }

  step(title: string, run: Step["run"], after: Step[] = []): Step {
    const step = { title, run, after };
    this.steps.push(step);
    return step;
  }

  http(title: string, send: () => Promise<Reply>, expected: number, after: Step[] = [], inspect?: Inspect) {
    return this.step(title, async () => {
      const reply = await send();
      return { note: explain(reply, expected) ?? inspect?.(reply), exchanges: [reply.exchange] };
    }, after);
  }

  auth(title: string, action: Action, expected: number, options: () => Parameters<typeof call>[2] = () => ({}), after: Step[] = [], inspect?: Inspect) {
    return this.http(title, () => call(this.target, action, options()), expected, after, inspect);
  }
}

function session(save: (token: string) => void): Inspect {
  return (reply) => {
    if (!reply.token) return "The response did not set a session cookie.";
    save(reply.token);
  };
}

function middleware(p: Plan) {
  const account = newAccount("middleware");
  p.auth("Security headers are sent", "health", 200, undefined, [], (r) =>
    r.headers.get("x-content-type-options") === "nosniff" && r.headers.get("content-security-policy") ? undefined : "Security headers are missing.");
  p.auth("A request from another website is refused", "login", 403, () => ({ body: account, csrf: false }));
  p.auth("A weak password is refused", "register", 400, () => ({ body: { ...account, password: "short" } }));
  p.auth("An oversized request is refused", "register", 413, () => ({ body: { ...account, password: "x".repeat(20_000) } }));
}

function sessions(p: Plan) {
  const account = newAccount("session");
  let token = "";
  const body = () => ({ body: account });
  const joined = p.auth("You can sign up", "register", 201, body);
  p.auth("The same email cannot sign up twice", "register", 409, body, [joined]);
  p.auth("A wrong password is refused", "login", 401, () => ({ body: { ...account, password: "not-the-password" } }), [joined]);
  const login = p.auth("You can log in", "login", 200, body, [joined], (r) => {
    token = r.token ?? "";
    return token && /httponly/i.test(r.headers.get("set-cookie") ?? "") && /samesite=lax/i.test(r.headers.get("set-cookie") ?? "") ? undefined : "The session cookie is absent or not HttpOnly and SameSite=Lax.";
  });
  p.auth("Who am I answers with your account", "me", 200, () => ({ token }), [login], (r) =>
    (r.exchange.response.body as { user?: { email?: string } } | null)?.user?.email === account.email ? undefined : "It answered with a different account.");
  p.auth("Someone not logged in is turned away", "me", 401);
  const logout = p.auth("You can log out", "logout", 204, () => ({ token }), [login]);
  p.auth("The old session stops working", "me", 401, () => ({ token }), [logout]);
}

function limits(p: Plan) {
  const guessed = newAccount("guess");
  p.step("Repeated password guessing is slowed down", async () => {
    const exchanges: Exchange[] = [];
    for (let i = 0; i < 8; i++) {
      const r = await call(p.target, "login", { body: guessed });
      exchanges.push(r.exchange);
      if (r.status === 429) return { exchanges };
      if (r.status !== 401) return { exchanges, note: explain(r, 401) };
    }
    return { exchanges, note: "No request was throttled in eight attempts." };
  });
}

/** Reads the code from the newest email to this address that links to the page, in the test mailbox. */
async function mailCode(email: string, page: "reset-password" | "verify-email" | "magic-link"): Promise<string | undefined> {
  const mailbox = "http://127.0.0.1:8025/api/v1";
  const read = async (path: string) => {
    const response = await fetch(mailbox + path, { cache: "no-store", signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error("Mailbox request failed.");
    return response.json();
  };
  const link = new RegExp(`/${page}\\?token=([A-Za-z0-9_-]+)`);
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const found = await read(`/search?query=${encodeURIComponent(`to:${email}`)}`);
      for (const message of found.messages ?? []) {
        const code = link.exec((await read(`/message/${message.ID}`)).Text)?.[1];
        if (code) return code;
      }
    } catch {
      throw new Error("Could not read the local test mailbox on port 8025.");
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

const noEmail =
  "No matching code was found. Check that the generated app delivers to the local test mailbox.";

const verified = (expected: boolean) => (reply: Reply) =>
  (reply.exchange.response.body as { user?: { verified?: boolean } } | null)?.user?.verified === expected
    ? undefined
    : `The account should be ${expected ? "verified" : "unverified"}.`;

function inbox(p: Plan, title: string, email: string, page: Parameters<typeof mailCode>[1], after: Step) {
  let code = "";
  const step = p.step(title, async () => {
    code = (await mailCode(email, page)) ?? "";
    return { note: code ? undefined : noEmail, exchanges: [] };
  }, [after]);
  return { step, code: () => code };
}

function verification(p: Plan) {
  const account = newAccount("verify");
  let signedUp = "", token = "";
  const body = () => ({ body: account });
  const joined = p.auth("A new account is ready", "register", 201, body, [], (r) => {
    signedUp = r.token ?? "";
    return undefined;
  });
  p.auth("Signing up logs you in", "me", 200, () => ({ token: signedUp }), [joined]);
  const mail = inbox(p, "A verification email arrives on sign-up", account.email, "verify-email", joined);
  const login = p.auth("You can log in before verifying", "login", 200, body, [joined], session((t) => { token = t; }));
  p.auth("The account starts unverified", "me", 200, () => ({ token }), [login], verified(false));
  const code = () => ({ token: mail.code() });
  p.auth("The code does nothing without logging in", "verify", 401, () => ({ body: code() }), [mail.step]);
  const verify = p.auth("The code verifies your email", "verify", 204, () => ({ token, body: code() }), [login, mail.step]);
  p.auth("The same code cannot be used twice", "verify", 400, () => ({ token, body: code() }), [verify]);
  p.auth("The account is now verified", "me", 200, () => ({ token }), [verify], verified(true));
}

function reset(p: Plan) {
  const account = newAccount("reset"), changed = newAccount("reset").password;
  const joined = p.auth("A new account is ready", "register", 201, () => ({ body: account }));
  const forgot = p.auth("You can ask for a reset email", "forgot", 200, () => ({ body: { email: account.email } }), [joined]);
  const mail = inbox(p, "The email arrives with a reset code", account.email, "reset-password", forgot);
  const body = () => ({ body: { token: mail.code(), password: changed } });
  const used = p.auth("The code sets a new password", "reset", 204, body, [mail.step]);
  p.auth("The same code cannot be used twice", "reset", 400, body, [used]);
  p.auth("The old password stops working", "login", 401, () => ({ body: account }), [used]);
  p.auth("The new password works", "login", 200, () => ({ body: { ...account, password: changed } }), [used]);
}

function magic(p: Plan) {
  const account = newAccount("magic");
  let token = "";
  const sent = p.auth("You can ask for a login link", "magicSend", 200, () => ({ body: { email: account.email } }));
  const mail = inbox(p, "The email arrives with a login link", account.email, "magic-link", sent);
  const body = () => ({ body: { token: mail.code() } });
  const login = p.auth("The link logs you in", "magicLogin", 200, body, [mail.step], session((t) => { token = t; }));
  p.auth("The account is made, and verified", "me", 200, () => ({ token }), [login], verified(true));
  p.auth("The same link cannot be used twice", "magicLogin", 400, body, [login]);
  p.auth("A made-up link is refused", "magicLogin", 400, () => ({ body: { token: "x".repeat(43) } }));
}

function roles(p: Plan) {
  const account = newAccount("role");
  let token = "";
  p.auth("Nobody gets into /admin without logging in", "admin", 401);
  p.auth("Signing up cannot ask to be admin", "register", 400, () => ({ body: { ...account, role: "admin" } }));
  const joined = p.auth("A new account is ready", "register", 201, () => ({ body: account }), [], session((t) => { token = t; }));
  p.auth("It is an ordinary user", "me", 200, () => ({ token }), [joined], (r) =>
    (r.exchange.response.body as { user?: { role?: string } } | null)?.user?.role === "user" ? undefined : "The role should be user.");
  p.auth("An ordinary user is refused by /admin", "admin", 403, () => ({ token }), [joined]);
  p.auth("A made-up login is refused by /admin", "admin", 401, () => ({ token: "a".repeat(43) }));
}

type Fields = Record<string, unknown>;

function crm(p: Plan, cleanup: Plan) {
  const account = newAccount("crm");
  let token = "";
  const joined = p.auth("Start a throwaway CRM session", "register", 201, () => ({ body: account }), [], session((t) => { token = t; }));
  const ids: Partial<Record<Resource, string>> = {};
  const created = new Map<Resource, Step>();
  const resources: { name: Resource; links: Resource[]; fields: () => Fields; patch: Fields }[] = [
    { name: "company", links: [], fields: () => ({ name: "Example Co", industry: "Retail" }), patch: { industry: "Services" } },
    { name: "contact", links: ["company"], fields: () => ({ name: "Example Contact", company_id: ids.company }), patch: { phone: "555-0101" } },
    { name: "deal", links: ["company", "contact"], fields: () => ({ title: "Example deal", value: 100, stage: "lead", company_id: ids.company, contact_id: ids.contact }), patch: { stage: "qualified" } },
    { name: "activity", links: ["contact", "deal"], fields: () => ({ kind: "call", note: "Follow up", done: false, contact_id: ids.contact, deal_id: ids.deal }), patch: { done: true } },
  ];
  const matches = (row: unknown, fields: Fields) => row !== null && typeof row === "object" &&
    Object.entries(fields).every(([key, value]) => (row as Fields)[key] === value);
  for (const { name, fields, links, patch } of resources) {
    const collection = crmCollections[name];
    const record = (r: Reply) => (r.exchange.response.body as Record<string, Fields> | null)?.[name];
    const create = p.http(`Create ${name}`, () => crmCall(p.target, name, "POST", { token, body: fields() }),
      201, [joined, ...links.map((link) => created.get(link)!)], (r) => {
        const row = record(r);
        if (!isRecordId(row?.id)) return `No valid ${name} ID returned; cleanup cannot identify this record.`;
        ids[name] = row.id; // Remember it for cleanup even if field validation fails.
        return matches(row, fields()) ? undefined : `Created ${name} did not match the submitted fields.`;
      });
    created.set(name, create);
    p.http(`List ${collection}`, () => crmCall(p.target, name, "GET", { token }), 200, [create], (r) => {
      const rows = (r.exchange.response.body as Fields | null)?.[collection];
      return Array.isArray(rows) && rows.some((row) => matches(row, { id: ids[name], ...fields() }))
        ? undefined : `The listing did not contain the created ${name} with its fields.`;
    });
    const updated: Inspect = (r) => matches(record(r), { id: ids[name], ...fields(), ...patch })
      ? undefined : `The ${name} fields did not match the update.`;
    const change = p.http(`Update ${name}`, () => crmCall(p.target, name, "PATCH", { token, body: patch }, ids[name]), 200, [create], updated);
    p.http(`Read updated ${name}`, () => crmCall(p.target, name, "GET", { token }, ids[name]), 200, [change], updated);
  }
  for (const { name } of resources.reverse()) {
    const remove = cleanup.http(`Delete ${name}`, () => crmCall(p.target, name, "DELETE", { token }, ids[name]), 204, [joined]);
    remove.condition = () => ids[name] ? undefined : `No owned ${name} ID was returned by creation.`;
    cleanup.http(`Confirm ${name} was deleted`, () => crmCall(p.target, name, "GET", { token }, ids[name]), 404, [remove]);
  }
}

export const suites = { middleware, sessions, verification, reset, magic, roles, crm, limits };
export type Suite = keyof typeof suites | "all";
export function isSuite(value: string): value is Suite {
  return value === "all" || Object.hasOwn(suites, value);
}

async function execute(step: Step, blocked?: string): Promise<CheckResult> {
  const before = step.after.find((prerequisite) => !prerequisite.result?.passed);
  const reason = blocked ?? (before ? `Requires “${before.title}” to pass.` : step.condition?.());
  if (reason) return step.result = { title: step.title, status: "skipped", passed: false, note: reason, exchanges: [] };
  let outcome: Outcome;
  try {
    outcome = await step.run();
  } catch (error) {
    outcome = { note: error instanceof Error ? error.message : "The check could not finish.", exchanges: [] };
  }
  const passed = !outcome.note;
  return step.result = { title: step.title, status: passed ? "passed" : "failed", passed, ...outcome };
}

export async function runSuite(target: Target, suite: Suite): Promise<CheckResult[]> {
  const preflight = new Plan(target);
  const health = await execute(preflight.auth("The app is running", "health", 200));
  const blocked = health.passed ? undefined : `App health check failed. ${health.note}`;
  const results = [health];
  for (const define of suite === "all" ? Object.values(suites) : [suites[suite]]) {
    const plan = new Plan(target), cleanup = new Plan(target);
    define(plan, cleanup);
    try {
      for (const step of plan.steps) results.push(await execute(step, blocked));
    } finally {
      for (const step of cleanup.steps) results.push(await execute(step, blocked));
    }
  }
  return results;
}
