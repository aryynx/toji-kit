// #file email-password
// Runs the real app with an in-memory database and mailbox, so nothing else is needed.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../src/app.ts";
import { listen } from "../src/listen.ts";
import type { Repository, StoredUser } from "../src/repositories/repository.types.ts";

const users = new Map<string, StoredUser>();
const active = new Map<string, string>();
const tokens = new Map<string, { subject: string; purpose: string }>();
const counts = new Map<string, number>();
const mail: string[] = [];
const byId = (id?: string) => [...users.values()].find((user) => user.id === id);
const add = (email: string, passwordHash: string) => {
  if (users.has(email)) return null;
  const user = { id: String(users.size + 1), email, verified: false, passwordHash };
  users.set(email, user);
  return { id: user.id, email, verified: false };
};
const publicUser = ({ id, email, verified }: StoredUser) => ({ id, email, verified });

const repo: Repository = {
  isAdmin: async () => false,
  grantAdmin: async () => {},
  revokeAdmin: async () => {},
  init: async () => {},
  close: async () => {},
  createUser: async (email) => add(email, ""),
  createUserWithPassword: async (email, passwordHash) => add(email, passwordHash),
  findUserByEmail: async (email) => users.get(email) ?? null,
  markEmailVerified: async (userId) => void (byId(userId)!.verified = true),
  claimAccount: async () => {}, // #google|magic-link
  findCredentials: async (email) => users.get(email) ?? null,
  setPassword: async (userId, passwordHash) => void (byId(userId)!.passwordHash = passwordHash),
  findUserByOAuth: async () => null, // #google
  linkOAuth: async () => {}, // #google
  createSession: async (tokenHash, userId) => void active.set(tokenHash, userId),
  findSessionUser: async (tokenHash) => {
    const user = byId(active.get(tokenHash));
    return user ? publicUser(user) : null;
  },
  deleteSession: async (tokenHash) => void active.delete(tokenHash),
  deleteUserSessions: async (userId) => {
    for (const [token, owner] of active) if (owner === userId) active.delete(token);
  },
  createEmailToken: async (tokenHash, subject, purpose) => void tokens.set(tokenHash, { subject, purpose }),
  takeEmailToken: async (tokenHash, purpose) => {
    const found = tokens.get(tokenHash);
    if (found?.purpose !== purpose) return null;
    tokens.delete(tokenHash);
    return found.subject;
  },
  hit: async (key, windowMs) => {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return { count: counts.get(key)!, resetAt: new Date(Date.now() + windowMs) };
  },
};

const mailer = { send: async (_to: string, _subject: string, text: string) => void mail.push(text) };
const tokenFrom = (page: string) => mail.findLast((text) => text.includes(`/${page}?token=`))!.match(/token=([\w-]+)/)![1];
const options = {
  production: false,
  appUrl: "http://app.test",
  google: { clientId: "id", clientSecret: "secret", redirectUri: "http://app.test/auth/google/callback" }, // #google
};
const server = await listen(createApp(repo, { mailer }, options), 0, "127.0.0.1");
const url = `http://127.0.0.1:${server.port}`;
after(() => server.close());

const post = (path: string, body?: object, headers: Record<string, string> = {}) =>
  fetch(url + path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf-protection": "1", ...headers },
    body: body && JSON.stringify(body),
  });
const me = (cookie: string) => fetch(`${url}/auth/me`, { headers: { cookie } });
const logIn = async (account: object) => {
  const reply = await post("/auth/login", account);
  return { status: reply.status, cookie: (reply.headers.get("set-cookie") ?? "").split(";")[0] };
};

const account = { email: "someone@example.test", password: "correct-horse" };

test("sign up, log in, read the account, log out", async () => {
  assert.equal((await post("/auth/register", account)).status, 201);
  assert.equal((await post("/auth/register", account)).status, 409);
  const { status, cookie } = await logIn(account);
  assert.equal(status, 200);
  assert.equal((await me(cookie)).status, 200);
  assert.equal((await post("/auth/logout", undefined, { cookie })).status, 204);
  assert.equal((await me(cookie)).status, 401);
});

test("forgotten password: one-time link, old sessions end", async () => {
  const { cookie } = await logIn(account);
  assert.equal((await post("/auth/forgot-password", { email: "nobody@example.test" })).status, 200);
  assert.equal(mail.filter((text) => text.includes("/reset-password")).length, 0);
  assert.equal((await post("/auth/forgot-password", { email: account.email })).status, 200);
  const token = tokenFrom("reset-password");

  const reset = { token, password: "a-new-password" };
  assert.equal((await post("/auth/reset-password", reset)).status, 204);
  assert.equal((await post("/auth/reset-password", reset)).status, 400);
  assert.equal((await me(cookie)).status, 401);
  assert.equal((await logIn(account)).status, 401);
  assert.equal((await logIn({ ...account, password: reset.password })).status, 200);
});

test("email verification: only the account's owner, logged in, and once", async () => {
  const owner = { email: "owner@example.test", password: "correct-horse" };
  const signedUp = await post("/auth/register", owner);
  // Signing up logs you in.
  assert.equal((await me(signedUp.headers.getSetCookie()[0].split(";")[0])).status, 200);
  const token = tokenFrom("verify-email");
  const { cookie } = await logIn(owner);
  const read = async () => ((await (await me(cookie)).json()) as { user: { verified: boolean } }).user.verified;
  assert.equal(await read(), false);
  // Neither someone who is not logged in, nor another account, can use the link.
  assert.equal((await post("/auth/verify-email", { token })).status, 401);
  await post("/auth/register", { email: "other@example.test", password: "correct-horse" });
  const other = await logIn({ email: "other@example.test", password: "correct-horse" });
  const theirs = tokenFrom("verify-email");
  assert.equal((await post("/auth/verify-email", { token: theirs }, { cookie })).status, 400);
  assert.equal(await read(), false);

  assert.equal((await post("/auth/send-verification", undefined, { cookie })).status, 204);
  const fresh = tokenFrom("verify-email");
  // A verification code cannot reset a password.
  assert.equal((await post("/auth/reset-password", { token: fresh, password: "another-one" })).status, 400);
  assert.equal((await post("/auth/verify-email", { token: fresh }, { cookie })).status, 204);
  assert.equal((await post("/auth/verify-email", { token: fresh }, { cookie })).status, 400);
  assert.equal(await read(), true);
  assert.equal((await me(other.cookie)).status, 200);
});

test("refuses bad input, missing CSRF header and password guessing", async () => {
  assert.equal((await post("/auth/register", { email: "a@b.co", password: "short" })).status, 400);
  assert.equal((await post("/auth/login", account, { "x-csrf-protection": "0" })).status, 403);
  const guess = { email: "guess@example.test", password: "wrong-password" };
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await post("/auth/login", guess)).status);
  assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
});

test("sends security headers and hides details of broken requests", async () => {
  const health = await fetch(`${url}/health`);
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await fetch(`${url}/nope`)).status, 404);
  const send = (body: string) =>
    fetch(`${url}/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-csrf-protection": "1" },
      body,
    });
  const broken = await send("{not json");
  assert.equal(broken.status, 400);
  assert.deepEqual(await broken.json(), { error: { message: "Invalid request." } });
  assert.equal((await send(JSON.stringify({ email: "a@b.co", password: "x".repeat(20_000) }))).status, 413);
});
