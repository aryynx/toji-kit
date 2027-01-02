import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { isSuite, runSuite } from "../landing/lib/checks";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const target = "express-postgres";
const token = "local_mock_session_token";
const json = (body: unknown, status = 200, headers?: HeadersInit) => Response.json(body, { status, headers });
const registered = () => json({}, 201, { "set-cookie": `session=${token}; HttpOnly; SameSite=Lax` });

// An in-memory backend with only the generated happy-path routes. No network fallback.
function crmBackend(fault?: "bad-contact" | "failed-delete") {
  const rows = new Map<string, Record<string, unknown>>();
  const deleted: string[] = [];
  const collections: Record<string, string> = { companies: "company", contacts: "contact", deals: "deal", activities: "activity" };
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    const [collection, id] = new URL(url).pathname.slice(1).split("/");
    if (collection === "health") return json({});
    if (collection === "auth" && id === "register") return registered();
    const name = collections[collection];
    if (!name || new Headers(init.headers).get("cookie") !== `session=${token}`) return json({}, 401);
    if (init.method !== "GET" && !new Headers(init.headers).has("x-csrf-protection")) return json({}, 403);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    if (init.method === "POST") {
      for (const [field, parent] of [["company_id", "companies"], ["contact_id", "contacts"], ["deal_id", "deals"]]) {
        if (field in body && body[field] !== rows.get(parent)?.id) return json({}, 400);
      }
      const row = { ...body, id: randomUUID() };
      rows.set(collection, row);
      if (fault === "bad-contact" && name === "contact") return json({ contact: { ...row, company_id: null } }, 201);
      return json({ [name]: row }, 201);
    }
    const row = rows.get(collection);
    if (!id && init.method === "GET") return json({ [collection]: row ? [row] : [], next: null });
    if (!row || row.id !== id) return json({}, 404);
    if (init.method === "PATCH") Object.assign(row, body);
    if (init.method === "DELETE") {
      deleted.push(collection);
      if (fault === "failed-delete" && name === "activity") return json({}, 500);
      rows.delete(collection);
      return new Response(null, { status: 204 });
    }
    return json({ [name]: row });
  });
  vi.stubGlobal("fetch", fetch);
  return { rows, deleted, fetch };
}

it("checks persisted CRUD and links for all four resources, then removes only its creations", async () => {
  const { rows, deleted, fetch } = crmBackend();
  const report = await runSuite(target, "crm");
  expect(isSuite("crm")).toBe(true);
  expect(report).toHaveLength(26);
  expect(report.filter((r) => !r.passed)).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(26);
  const creates = fetch.mock.calls.filter(([url, opts]) => opts.method === "POST" && !url.includes("/auth/"));
  const bodies = creates.map(([, opts]) => JSON.parse(String(opts.body)));
  expect(bodies[1].company_id).toEqual(expect.any(String));
  expect(bodies[2]).toMatchObject({ company_id: bodies[1].company_id, contact_id: expect.any(String) });
  expect(bodies[3]).toMatchObject({ contact_id: bodies[2].contact_id, deal_id: expect.any(String) });
  expect(JSON.stringify(report)).not.toContain(token);
  expect(deleted).toEqual(["activities", "deals", "contacts", "companies"]);
  expect(rows.size).toBe(0);
});

it("cleans up a created record even when its returned fields fail validation", async () => {
  const { rows, deleted, fetch } = crmBackend("bad-contact");
  const report = await runSuite(target, "crm");
  expect(report).toHaveLength(26);
  expect(report.filter((r) => r.status === "failed").map((r) => r.title)).toEqual(["Create contact"]);
  expect(report.find((r) => r.title === "Create deal")).toMatchObject({ status: "skipped", note: expect.stringContaining("Create contact"), exchanges: [] });
  expect(report.filter((r) => r.status !== "skipped")).toHaveLength(fetch.mock.calls.length);
  expect(deleted).toEqual(["contacts", "companies"]);
  expect(rows.size).toBe(0);
});

it("records a cleanup failure and continues cleaning up the other owned records", async () => {
  const { rows, deleted } = crmBackend("failed-delete");
  const report = await runSuite(target, "crm");
  expect(report.filter((r) => r.status === "failed").map((r) => r.title)).toEqual(["Delete activity"]);
  expect(report.filter((r) => r.status === "skipped").map((r) => r.title)).toEqual(["Confirm activity was deleted"]);
  expect(deleted).toHaveLength(4);
  expect([...rows.keys()]).toEqual(["activities"]);
});

it("reports the complete all plan when the selected app is offline", async () => {
  const fetch = vi.fn().mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", fetch);
  const report = await runSuite(target, "all");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(report).toHaveLength(67);
  expect(report[0].status).toBe("failed");
  expect(report.slice(1).every((r) => r.status === "skipped" && r.note?.includes("health check failed") && !r.exchanges.length)).toBe(true);
  expect(report.some((r) => r.title === "Delete activity")).toBe(true);
});

it("reports missing mail separately from checks that needed the code", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/auth/register")) return registered();
    return json(url.includes(":8025/") ? { messages: [] } : {});
  }));
  const pending = runSuite(target, "reset");
  await vi.runAllTimersAsync();
  const report = await pending;
  expect(report.map((r) => r.status)).toEqual(["passed", "passed", "passed", "failed", "skipped", "skipped", "skipped", "skipped"]);
  expect(report[3].note).toContain("No matching code");
  expect(report.flatMap((r) => r.exchanges)).toHaveLength(3);
});

it("records a mailbox outage without skipping independent checks", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.includes(":8025/")) throw new Error("offline");
    if (url.endsWith("/verify")) return json({}, 400);
    return json({});
  }));
  const report = await runSuite(target, "magic");
  expect(report.map((r) => r.status)).toEqual(["passed", "passed", "failed", "skipped", "skipped", "skipped", "passed"]);
  expect(report[2].note).toContain("Could not read the local test mailbox");
});

it("does not attempt CRM reads, writes or deletes without the throwaway session", async () => {
  const fetch = vi.fn(async (url: string) => url.endsWith("/auth/register") ? json({}, 201) : json({}));
  vi.stubGlobal("fetch", fetch);
  const report = await runSuite(target, "crm");
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(report).toHaveLength(26);
  expect(report[1]).toMatchObject({ status: "failed", note: expect.stringContaining("session cookie") });
  expect(report.slice(2).every((r) => r.status === "skipped" && r.note && !r.exchanges.length)).toBe(true);
});
