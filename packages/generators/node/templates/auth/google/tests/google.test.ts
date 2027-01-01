// #file google
// Runs the real app with an in-memory database and a pretend Google, so nothing else is needed.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../src/app.ts";
import { listen } from "../src/listen.ts";
import type { Repository, User } from "../src/repositories/repository.types.ts";

const users: User[] = [];
const links = new Map<string, string>();
const sessions = new Map<string, string>();
const byId = (id?: string) => users.find((user) => user.id === id) ?? null;
const add = async (email: string) => {
  if (users.some((user) => user.email === email)) return null;
  const user = { id: String(users.length + 1), email };
  users.push(user);
  return user;
};

const repo: Repository = {
  init: async () => {},
  close: async () => {},
  createUser: add,
  findUserByEmail: async (email) => users.find((user) => user.email === email) ?? null,
  findUserByOAuth: async (provider, subject) => byId(links.get(`${provider}:${subject}`)),
  linkOAuth: async (provider, subject, userId) => void links.set(`${provider}:${subject}`, userId),
  createSession: async (tokenHash, userId) => void sessions.set(tokenHash, userId),
  findSessionUser: async (tokenHash) => byId(sessions.get(tokenHash)),
  deleteSession: async (tokenHash) => void sessions.delete(tokenHash),
  deleteUserSessions: async () => {},
  hit: async (_key, windowMs) => ({ count: 1, resetAt: new Date(Date.now() + windowMs) }),
  createUserWithPassword: async () => null, // #email-password
  findCredentials: async () => null, // #email-password
  setPassword: async () => {}, // #email-password
  createResetToken: async () => {}, // #email-password
  takeResetToken: async () => null, // #email-password
};

// What the pretend Google says about the person signing in.
let claims: Record<string, unknown> = {};
const google = {
  clientId: "client",
  clientSecret: "secret",
  redirectUri: "http://app.test/auth/google/callback",
  send: (async () =>
    Response.json({ id_token: `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s` })) as typeof fetch,
};

const services = {
  mailer: { send: async () => {} }, // #email-password
};
const app = createApp(repo, services, { production: false, appUrl: "http://app.test/home", google });
const server = await listen(app, 0, "127.0.0.1");
const url = `http://127.0.0.1:${server.port}`;
after(() => server.close());

const get = (path: string, cookie = "") => fetch(url + path, { redirect: "manual", headers: { cookie } });

/** Goes to Google and comes back, answering as the person with this email. */
async function signIn(email: string, subject: string, change: Record<string, unknown> = {}) {
  const start = await get("/auth/google");
  assert.equal(start.status, 302);
  const attempt = start.headers.getSetCookie()[0].split(";")[0];
  const sent = new URL(start.headers.get("location")!);
  assert.equal(sent.host, "accounts.google.com");
  assert.equal(sent.searchParams.get("code_challenge_method"), "S256");
  claims = {
    iss: "https://accounts.google.com",
    aud: "client",
    exp: Date.now() / 1000 + 60,
    nonce: sent.searchParams.get("nonce"),
    email_verified: true,
    sub: subject,
    email,
    ...change,
  };
  const back = await get(`/auth/google/callback?code=c&state=${sent.searchParams.get("state")}`, attempt);
  assert.equal(back.status, 302);
  const session = back.headers.getSetCookie().find((item) => item.startsWith("session="));
  return { location: back.headers.get("location"), session: session?.split(";")[0] };
}

test("a new person is signed in, and gets the same account next time", async () => {
  const first = await signIn("Sam@Example.test", "g-1");
  assert.equal(first.location, "http://app.test/home");
  const me = await get("/auth/me", first.session);
  assert.equal(((await me.json()) as { user: User }).user.email, "sam@example.test");
  await signIn("sam@example.test", "g-1");
  assert.equal(users.length, 1);
});

test("an existing account is not taken over by a matching email", async () => {
  await add("owner@example.test");
  const result = await signIn("owner@example.test", "g-2");
  assert.equal(result.location, "http://app.test/home?error=login_to_link");
  assert.equal(result.session, undefined);
});

test("refuses a forged return and an answer meant for someone else", async () => {
  const forged = await get("/auth/google/callback?code=c&state=made-up");
  assert.equal(forged.headers.get("location"), "http://app.test/home?error=google_failed");
  for (const wrong of [{ aud: "other" }, { nonce: "old" }, { exp: 1 }, { email_verified: false }, { iss: "evil" }]) {
    const result = await signIn("eve@example.test", "g-3", wrong);
    assert.equal(result.session, undefined);
  }
  assert.equal(users.some((user) => user.email === "eve@example.test"), false);
});
