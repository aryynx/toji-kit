// The __many__ routes with an in-memory store: who may see and change what.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import express from "express";
import { listen } from "../src/listen.ts";
import { handleError } from "../src/middleware/errors.ts";
import type { __One__, __One__Input, __One__Store } from "../src/repositories/__one__.types.ts";
import type { SessionRepository } from "../src/repositories/repository.types.ts";
import { __camel__Routes } from "../src/routes/__one__.routes.ts";
import { startSession } from "../src/services/session.service.ts";

const tokens = new Map<string, string>();
const sessions = {
  createSession: async (hash: string, userId: string) => void tokens.set(hash, userId),
  findSessionUser: async (hash: string) => {
    const id = tokens.get(hash);
    return id ? { id, email: `${id}@example.test`, verified: true } : null;
  },
} as unknown as SessionRepository;

const rows = new Map<string, __One__ & { userId: string }>();
const visible = ({ userId: _, ...__camel__ }: __One__ & { userId: string }) => __camel__;
const mine = (userId: string, id: string) => (rows.get(id)?.userId === userId ? rows.get(id)! : null);
const store: __One__Store = {
  list: async (userId) => [...rows.values()].filter((row) => row.userId === userId).map(visible),
  find: async (userId, id) => (mine(userId, id) ? visible(mine(userId, id)!) : null),
  create: async (userId, input) => {
    const row = { id: randomUUID(), userId, ...input };
    rows.set(row.id, row);
    return visible(row);
  },
  update: async (userId, id, changes) => {
    const row = mine(userId, id);
    if (!row) return null;
    Object.assign(row, changes);
    return visible(row);
  },
  remove: async (userId, id) => Boolean(mine(userId, id)) && rows.delete(id),
};

const app = express();
app.use(express.json());
app.use("/__many__", __camel__Routes(sessions, store));
app.use(handleError);
const server = await listen(app, 0, "127.0.0.1");
after(() => server.close());

const logIn = async (userId: string) => `session=${await startSession(sessions, userId)}`;
const ask = (method: string, path: string, cookie = "", body?: unknown) =>
  fetch(`http://127.0.0.1:${server.port}/__many__${path}`, {
    method,
    headers: { cookie, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const sample: __One__Input = {
  @each __field__: __tsSample__,
};

test("nobody gets in without logging in", async () => {
  assert.equal((await ask("GET", "")).status, 401);
  assert.equal((await ask("POST", "", "", sample)).status, 401);
});

test("a user creates, reads, changes and deletes their own __one__", async () => {
  const cookie = await logIn("ann");
  const made = await ask("POST", "", cookie, sample);
  assert.equal(made.status, 201);
  const { __one__ } = (await made.json()) as { __one__: __One__ };
  assert.equal((await ask("GET", `/${__one__.id}`, cookie)).status, 200);
  assert.equal((await ask("PATCH", `/${__one__.id}`, cookie, sample)).status, 200);
  assert.equal((await ask("DELETE", `/${__one__.id}`, cookie)).status, 204);
  assert.equal((await ask("GET", `/${__one__.id}`, cookie)).status, 404);
});

test("another user cannot see, change or delete it", async () => {
  const { __one__ } = (await (await ask("POST", "", await logIn("ann"), sample)).json()) as { __one__: __One__ };
  const other = await logIn("bob");
  assert.equal((await ask("GET", `/${__one__.id}`, other)).status, 404);
  assert.equal((await ask("PATCH", `/${__one__.id}`, other, sample)).status, 404);
  assert.equal((await ask("DELETE", `/${__one__.id}`, other)).status, 404);
  assert.deepEqual(await (await ask("GET", "", other)).json(), { __many__: [] });
});

test("wrong or extra fields are refused", async () => {
  const cookie = await logIn("ann");
  assert.equal((await ask("POST", "", cookie, {})).status, 400);
  assert.equal((await ask("POST", "", cookie, { ...sample, userId: "bob" })).status, 400);
  assert.equal((await ask("POST", "", cookie, { ...sample, id: randomUUID() })).status, 400);
  assert.equal((await ask("GET", "/not-an-id", cookie)).status, 404);
});
