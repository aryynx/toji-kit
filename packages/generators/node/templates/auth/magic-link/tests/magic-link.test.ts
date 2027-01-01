// #file magic-link
// Runs the real app with an in-memory database and mailbox, so nothing else is needed.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../src/app.ts";
import { listen } from "../src/listen.ts";
import type { Repository, User } from "../src/repositories/repository.types.ts";

const users: User[] = [];
const sessions = new Map<string, string>();
const tokens = new Map<string, { subject: string; purpose: string }>();
const counts = new Map<string, number>();
const mail: string[] = [];
const byId = (id?: string) => users.find((user) => user.id === id) ?? null;
const add = async (email: string) => {
  if (users.some((user) => user.email === email)) return null;
  const user = { id: String(users.length + 1), email, verified: false };
  users.push(user);
  return user;
};

const repo: Repository = {
  isAdmin: async () => false,
  grantAdmin: async () => {},
  revokeAdmin: async () => {},
  init: async () => {},
  close: async () => {},
  createUser: add,
  findUserByEmail: async (email) => users.find((user) => user.email === email) ?? null,
  markEmailVerified: async (userId) => void (byId(userId)!.verified = true), // #email-password
  claimAccount: async (userId) => {
    const user = byId(userId)!;
    if (user.verified) return;
    for (const [token, owner] of sessions) if (owner === userId) sessions.delete(token);
    user.verified = true;
  },
  findUserByOAuth: async () => null, // #google
  linkOAuth: async () => {}, // #google
  createSession: async (tokenHash, userId) => void sessions.set(tokenHash, userId),
  findSessionUser: async (tokenHash) => byId(sessions.get(tokenHash)),
  deleteSession: async (tokenHash) => void sessions.delete(tokenHash),
  deleteUserSessions: async () => {},
  createUserWithPassword: async () => null, // #email-password
  findCredentials: async () => null, // #email-password
  setPassword: async () => {}, // #email-password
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

const services = { mailer: { send: async (_to: string, _subject: string, text: string) => void mail.push(text) } };
const options = {
  production: false,
  appUrl: "http://app.test",
  google: { clientId: "id", clientSecret: "secret", redirectUri: "http://app.test/auth/google/callback" }, // #google
};
const app = createApp(repo, services, options);
const server = await listen(app, 0, "127.0.0.1");
const url = `http://127.0.0.1:${server.port}`;
after(() => server.close());

const post = (path: string, body: unknown) =>
  fetch(url + path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf-protection": "1" },
    body: JSON.stringify(body),
  });

async function linkFor(email: string) {
  assert.equal((await post("/auth/magic-link", { email })).status, 200);
  return mail.at(-1)!.match(/magic-link\?token=([\w-]+)/)![1];
}

test("the link logs you in once, and makes the account only then", async () => {
  const token = await linkFor("New@Example.test");
  assert.equal(users.length, 0);
  const first = await post("/auth/magic-link/verify", { token });
  assert.equal(first.status, 200);
  const cookie = first.headers.getSetCookie()[0].split(";")[0];
  const me = (await (await fetch(`${url}/auth/me`, { headers: { cookie } })).json()) as { user: User };
  assert.deepEqual(me.user, { id: "1", email: "new@example.test", verified: true, role: "user" });
  assert.equal((await post("/auth/magic-link/verify", { token })).status, 400);
});

test("removes the logins of whoever signed up first with your email", async () => {
  const planted = await add("owner@example.test");
  await repo.createSession("attackers-session", planted!.id, new Date(Date.now() + 60_000));
  await post("/auth/magic-link/verify", { token: await linkFor("owner@example.test") });
  assert.equal(sessions.has("attackers-session"), false);
});

test("refuses a made-up link and limits how many can be asked for", async () => {
  assert.equal((await post("/auth/magic-link/verify", { token: "x".repeat(43) })).status, 400);
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await post("/auth/magic-link", { email: "a@example.test" })).status);
  assert.deepEqual(statuses, [200, 200, 200, 429]);
});
