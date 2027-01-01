import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { runBots } from "../packages/testing/bot-users/bots.ts";

const root = mkdtempSync(join(tmpdir(), "tojikit-bots-"));
const servers: Server[] = [];
afterAll(() => {
  for (const server of servers) server.close();
  rmSync(root, { recursive: true, force: true });
});

/** A pretend app that behaves like a generated one. `broken` keeps sessions alive after log out. */
async function app(broken = false) {
  const users = new Map<string, string>();
  const sessions = new Map<string, string>();
  let logins = 0;
  let limited = false;
  const server = createServer((request, response) => {
    let text = "";
    request.on("data", (chunk) => (text += chunk));
    request.on("end", () => {
      const send = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
        response.writeHead(status, headers).end(status === 204 ? undefined : JSON.stringify(body));
      const token = request.headers.cookie?.split("session=")[1] ?? "";
      if (request.url === "/health") return send(200);
      if (request.method === "POST" && request.headers["x-csrf-protection"] !== "1") return send(403);
      if (request.url === "/auth/register") {
        // Refuses once, to check the bots wait and try again.
        if (!limited) return (limited = true), send(429, {}, { "retry-after": "1" });
        const { email, password } = JSON.parse(text);
        if (users.has(email)) return send(409);
        users.set(email, password);
        return send(201);
      }
      if (request.url === "/auth/login") {
        const { email, password } = JSON.parse(text);
        if (users.get(email) !== password) return send(401);
        const id = String(++logins).padStart(30, "s");
        sessions.set(id, email);
        return send(200, {}, { "set-cookie": `session=${id}; Path=/; HttpOnly` });
      }
      if (request.url === "/auth/logout") {
        if (!broken) sessions.delete(token);
        return send(204);
      }
      const email = sessions.get(token);
      return email ? send(200, { user: { email } }) : send(401);
    });
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const options = { users: 4, visits: 2, concurrency: 2, think: 0, seed: "same" };
const python = (url: string, report: string) =>
  promisify(execFile)(
    process.platform === "win32" ? "python" : "python3",
    ["-m", "tojikit", "bots", "--url", url, "--users", "4", "--concurrency", "2", "--seed", "same", "--report", report],
    {
      env: {
        ...process.env,
        PYTHONPATH: fileURLToPath(new URL("../packages/cli-python", import.meta.url)),
        PYTHONDONTWRITEBYTECODE: "1",
      },
    },
  );

describe("bot users", () => {
  it("finishes every journey, waits for a rate limit and can be repeated", { timeout: 30_000 }, async () => {
    const url = await app();
    const first = await runBots({ ...options, url });
    expect(first.report.journeys).toEqual({ passed: 4, failed: 0 });
    expect(first.report.rateLimitWaits).toBe(1);
    const again = await runBots({ ...options, url });
    expect(again.report.journeys.failed).toBe(0);
    expect(again.report.requests.total).toBe(first.report.requests.total);
    expect(JSON.stringify(first.report)).not.toMatch(/password|"seed"|session=/);
  });

  it("does the same from Python", { timeout: 30_000 }, async () => {
    const url = await app();
    const report = join(root, "python.json");
    await python(url, report);
    const fromPython = JSON.parse(readFileSync(report, "utf8"));
    const fromNode = (await runBots({ ...options, url })).report;
    expect(fromPython.journeys).toEqual(fromNode.journeys);
    expect(fromPython.requests.total).toBe(fromNode.requests.total);
    expect(Object.keys(fromPython)).toEqual(Object.keys(fromNode));
  });

  it("reports an app that leaves people logged in", { timeout: 30_000 }, async () => {
    const url = await app(true);
    const { report } = await runBots({ ...options, url });
    expect(report.journeys.failed).toBe(4);
    expect(report.failures[0].step).toBe("after log out");
    await expect(python(url, join(root, "broken.json"))).rejects.toMatchObject({ code: 1 });
  });

  it("refuses other computers and silly numbers", async () => {
    await expect(runBots({ ...options, url: "https://example.com" })).rejects.toThrow("not this computer");
    await expect(runBots({ ...options, users: 10_000, url: "http://localhost:1" })).rejects.toThrow("--users");
  });
});
