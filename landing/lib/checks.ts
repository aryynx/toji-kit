// Server only: the automated checks. Every run uses new throwaway accounts.
import { randomBytes } from "node:crypto";
import { call, type Action, type Exchange, type Reply, type Target } from "./backend";

export interface CheckResult {
  title: string;
  passed: boolean;
  note?: string;
  exchanges: Exchange[];
}

function newAccount(label: string) {
  return {
    email: `tojikit-${label}-${randomBytes(6).toString("hex")}@example.test`,
    password: randomBytes(12).toString("base64url"),
  };
}

function explain(reply: Reply, expected: number): string | undefined {
  if (reply.status === expected) return undefined;
  if (reply.status === 0) return String(reply.exchange.response.body);
  if (reply.status === 429) return "Too many attempts just now. Wait a minute and run it again.";
  return `Expected status ${expected}, got ${reply.status}.`;
}

/** Each group makes its own account, so it can be run on its own. */
function checker(target: Target) {
  const results: CheckResult[] = [];
  return {
    results,
    async check(
      title: string,
      action: Action,
      expected: number,
      options: Parameters<typeof call>[2] = {},
      also?: (reply: Reply) => string | undefined,
    ): Promise<Reply> {
      const reply = await call(target, action, options);
      const note = explain(reply, expected) ?? also?.(reply);
      results.push({ title, passed: !note, note, exchanges: [reply.exchange] });
      return reply;
    },
  };
}

async function middleware(target: Target) {
  const { results, check } = checker(target);
  const account = newAccount("middleware");
  await check("Security headers are sent", "health", 200, {}, (reply) =>
    reply.headers.get("x-content-type-options") === "nosniff" &&
    reply.headers.get("content-security-policy")
      ? undefined
      : "Security headers are missing.",
  );
  await check("A request from another website is refused", "login", 403, {
    body: account,
    csrf: false,
  });
  await check("A weak password is refused", "register", 400, {
    body: { ...account, password: "short" },
  });
  await check("An oversized request is refused", "register", 413, {
    body: { ...account, password: "x".repeat(20_000) },
  });
  return results;
}

async function sessions(target: Target) {
  const { results, check } = checker(target);
  const account = newAccount("session");
  await check("You can sign up", "register", 201, { body: account });
  await check("The same email cannot sign up twice", "register", 409, { body: account });
  await check("A wrong password is refused", "login", 401, {
    body: { ...account, password: "not-the-password" },
  });
  const login = await check("You can log in", "login", 200, { body: account }, (reply) => {
    const cookie = reply.headers.get("set-cookie") ?? "";
    return reply.token && /httponly/i.test(cookie) && /samesite=lax/i.test(cookie)
      ? undefined
      : "The session cookie is not HttpOnly and SameSite=Lax.";
  });
  const token = login.token;
  await check("Who am I answers with your account", "me", 200, { token }, (reply) =>
    JSON.stringify(reply.exchange.response.body).includes(account.email)
      ? undefined
      : "It answered with a different account.",
  );
  await check("Someone not logged in is turned away", "me", 401);
  await check("You can log out", "logout", 204, { token });
  await check("The old session stops working", "me", 401, { token });
  return results;
}

async function limits(target: Target): Promise<CheckResult[]> {
  const guessed = newAccount("guess");
  const attempts: Reply[] = [];
  while (attempts.length < 8 && ![0, 429].includes(attempts.at(-1)?.status ?? -1)) {
    attempts.push(await call(target, "login", { body: guessed }));
  }
  const last = attempts.at(-1)!;
  const slowed = last.status === 429;
  const wait = last.headers.get("retry-after");
  return [
    {
      title: "Repeated password guessing is slowed down",
      passed: slowed,
      note: slowed
        ? `Attempt ${attempts.length} was blocked. Try again in ${wait ?? "a few"} seconds.`
        : "Eight wrong guesses in a row were all accepted for checking.",
      exchanges: attempts.map((reply) => reply.exchange),
    },
  ];
}

/** Reads the code from the newest email to this address that links to the page, in the test mailbox. */
async function mailCode(email: string, page: "reset-password" | "verify-email" | "magic-link"): Promise<string | undefined> {
  const mailbox = "http://127.0.0.1:8025/api/v1";
  const read = async (path: string) =>
    (await fetch(mailbox + path, { cache: "no-store", signal: AbortSignal.timeout(3000) })).json();
  const link = new RegExp(`/${page}\\?token=([A-Za-z0-9_-]+)`);
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const found = await read(`/search?query=${encodeURIComponent(`to:${email}`)}`);
      for (const message of found.messages ?? []) {
        const code = link.exec((await read(`/message/${message.ID}`)).Text)?.[1];
        if (code) return code;
      }
    } catch {
      return undefined;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
}

const noEmail =
  "No email in the test mailbox. Start it (node scripts/mailbox.mjs), and remove SMTP_URL from .env.local while running checks.";

const verified = (expected: boolean) => (reply: Reply) =>
  (reply.exchange.response.body as { user?: { verified?: boolean } } | null)?.user?.verified === expected
    ? undefined
    : `The account should be ${expected ? "verified" : "unverified"}.`;

async function verification(target: Target) {
  const { results, check } = checker(target);
  const account = newAccount("verify");
  const joined = await check("A new account is ready", "register", 201, { body: account });
  await check("Signing up logs you in", "me", 200, { token: joined.token });
  const code = await mailCode(account.email, "verify-email");
  results.push({
    title: "A verification email arrives on sign-up",
    passed: Boolean(code),
    note: code ? undefined : noEmail,
    exchanges: [],
  });
  if (!code) return results;
  const { token } = await check("You can log in before verifying", "login", 200, { body: account });
  await check("The account starts unverified", "me", 200, { token }, verified(false));
  await check("The code does nothing without logging in", "verify", 401, { body: { token: code } });
  await check("The code verifies your email", "verify", 204, { token, body: { token: code } });
  await check("The same code cannot be used twice", "verify", 400, { token, body: { token: code } });
  await check("The account is now verified", "me", 200, { token }, verified(true));
  return results;
}

async function reset(target: Target) {
  const { results, check } = checker(target);
  const account = newAccount("reset");
  const changed = newAccount("reset").password;
  await check("A new account is ready", "register", 201, { body: account });
  await check("You can ask for a reset email", "forgot", 200, { body: { email: account.email } });
  const token = await mailCode(account.email, "reset-password");
  results.push({
    title: "The email arrives with a reset code",
    passed: Boolean(token),
    note: token ? undefined : noEmail,
    exchanges: [],
  });
  if (!token) return results;
  await check("The code sets a new password", "reset", 204, { body: { token, password: changed } });
  await check("The same code cannot be used twice", "reset", 400, {
    body: { token, password: changed },
  });
  await check("The old password stops working", "login", 401, { body: account });
  await check("The new password works", "login", 200, { body: { ...account, password: changed } });
  return results;
}

async function magic(target: Target) {
  const { results, check } = checker(target);
  const account = newAccount("magic");
  await check("You can ask for a login link", "magicSend", 200, { body: { email: account.email } });
  const code = await mailCode(account.email, "magic-link");
  results.push({ title: "The email arrives with a login link", passed: Boolean(code), note: code ? undefined : noEmail, exchanges: [] });
  if (!code) return results;
  const { token } = await check("The link logs you in", "magicLogin", 200, { body: { token: code } });
  await check("The account is made, and verified", "me", 200, { token }, verified(true));
  await check("The same link cannot be used twice", "magicLogin", 400, { body: { token: code } });
  await check("A made-up link is refused", "magicLogin", 400, { body: { token: "x".repeat(43) } });
  return results;
}

async function roles(target: Target) {
  const { results, check } = checker(target);
  const account = newAccount("role");
  await check("Nobody gets into /admin without logging in", "admin", 401);
  await check("Signing up cannot ask to be admin", "register", 400, { body: { ...account, role: "admin" } });
  const { token } = await check("A new account is ready", "register", 201, { body: account });
  await check("It is an ordinary user", "me", 200, { token }, (reply) =>
    (reply.exchange.response.body as { user?: { role?: string } } | null)?.user?.role === "user"
      ? undefined
      : "The role should be user.",
  );
  await check("An ordinary user is refused by /admin", "admin", 403, { token });
  await check("A made-up login is refused by /admin", "admin", 401, { token: "a".repeat(43) });
  return results;
}

export const suites = { middleware, sessions, limits, verification, reset, magic, roles };
export type Suite = keyof typeof suites | "all";

export function isSuite(value: string): value is Suite {
  return value === "all" || Object.hasOwn(suites, value);
}

export async function runSuite(target: Target, suite: Suite): Promise<CheckResult[]> {
  const health = await call(target, "health");
  const running: CheckResult = {
    title: "The app is running",
    passed: health.status === 200,
    note: explain(health, 200),
    exchanges: [health.exchange],
  };
  if (!running.passed) return [running];

  const results = [running];
  // One after another, so the rate limit of one group does not disturb the next.
  for (const run of suite === "all" ? Object.values(suites) : [suites[suite]]) {
    results.push(...(await run(target)));
  }
  return results;
}
