// Attacks on the admin role, against the real app with an in-memory database.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../src/app.ts";
import { listen } from "../src/listen.ts";
import type { Repository, User } from "../src/repositories/repository.types.ts";
import { makeAdmin, removeAdmin } from "../src/services/admin.service.ts";
import { startSession } from "../src/services/session.service.ts";

const users: User[] = [
  { id: "1", email: "boss@example.test", verified: true },
  { id: "2", email: "someone@example.test", verified: true },
  { id: "3", email: "unproven@example.test", verified: false },
];
const admins = new Set<string>();
const sessions = new Map<string, string>();
const byId = (id?: string) => users.find((user) => user.id === id) ?? null;

const repo: Repository = {
  init: async () => {},
  close: async () => {},
  isAdmin: async (userId) => admins.has(userId),
  grantAdmin: async (userId) => void admins.add(userId),
  revokeAdmin: async (userId) => void admins.delete(userId),
  createUser: async () => null,
  findUserByEmail: async (email) => users.find((user) => user.email === email) ?? null,
  markEmailVerified: async () => {}, // #email-password
  claimAccount: async () => {}, // #google|magic-link
  createSession: async (tokenHash, userId) => void sessions.set(tokenHash, userId),
  findSessionUser: async (tokenHash) => byId(sessions.get(tokenHash)),
  deleteSession: async (tokenHash) => void sessions.delete(tokenHash),
  deleteUserSessions: async (userId) => {
    for (const [token, owner] of sessions) if (owner === userId) sessions.delete(token);
  },
  hit: async (_key, windowMs) => ({ count: 1, resetAt: new Date(Date.now() + windowMs) }),
  createUserWithPassword: async () => null, // #email-password
  findCredentials: async () => null, // #email-password
  setPassword: async () => {}, // #email-password
  createEmailToken: async () => {}, // #email-password|magic-link
  takeEmailToken: async () => null, // #email-password|magic-link
  findUserByOAuth: async () => null, // #google
  linkOAuth: async () => {}, // #google
};

const services = {
  mailer: { send: async () => {} }, // #email-password|magic-link
};
const options = {
  production: false,
  appUrl: "http://app.test",
  google: { clientId: "id", clientSecret: "secret", redirectUri: "http://app.test/auth/google/callback" }, // #google
};
const server = await listen(createApp(repo, services, options), 0, "127.0.0.1");
const url = `http://127.0.0.1:${server.port}`;
after(() => server.close());

const logIn = async (userId: string) => `session=${await startSession(repo, userId)}`;
const ask = (path: string, cookie = "", init: RequestInit = {}) =>
  fetch(url + path, { ...init, headers: { cookie, "x-csrf-protection": "1", ...init.headers } });
const status = async (path: string, cookie?: string, init?: RequestInit) => (await ask(path, cookie, init)).status;

test("only a logged-in admin gets in", async () => {
  assert.equal(await status("/admin/check"), 401);
  assert.equal(await status("/admin/check", await logIn("2")), 403);
});

test("claiming to be an admin changes nothing", async () => {
  const cookie = await logIn("2");
  assert.equal(await status("/admin/check?role=admin", `${cookie}; role=admin; isAdmin=true`), 403);
  assert.equal(await status("/admin/check", cookie, { headers: { "x-role": "admin", authorization: "Bearer admin" } }), 403);
  assert.equal(await status("/admin/check", "session=admin"), 401);
  assert.equal(await status("/admin/check", `session=${"a".repeat(43)}`), 401);
});

test("another spelling of the address or another method does not slip past", async () => {
  const cookie = await logIn("2");
  for (const path of ["/ADMIN/check", "/admin/CHECK", "/admin/check/", "//admin/check", "/admin/%63heck", "/admin/../admin/check"]) {
    assert.notEqual(await status(path, cookie), 200, path);
  }
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.equal(await status("/admin/check", cookie, { method }), 403, method);
  }
});

test("an unverified or unknown account cannot be made admin", async () => {
  await assert.rejects(makeAdmin(repo, "unproven@example.test"), /not verified/);
  await assert.rejects(makeAdmin(repo, "nobody@example.test"), /No account/);
  assert.equal(admins.size, 0);
});

test("becoming admin ends old logins, and losing it works at once", async () => {
  const before = await logIn("1");
  await makeAdmin(repo, "Boss@Example.test");
  // A session taken before the promotion is worth nothing now.
  assert.equal(await status("/admin/check", before), 401);
  const cookie = await logIn("1");
  assert.equal(await status("/admin/check", cookie), 200);
  const me = (await (await ask("/auth/me", cookie)).json()) as { user: { role: string } };
  assert.equal(me.user.role, "admin");

  await removeAdmin(repo, "boss@example.test");
  assert.equal(await status("/admin/check", cookie), 403);
});
// #if email-password

test("signing up cannot ask for a role", async () => {
  const response = await ask("/auth/register", "", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "new@example.test", password: "correct-horse", role: "admin" }),
  });
  assert.equal(response.status, 400);
  assert.equal(admins.size, 0);
});
// #endif
