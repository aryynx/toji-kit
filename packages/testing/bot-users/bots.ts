// Simulated users who sign up, log in, look around, log out and come back.
// The Python copy is packages/cli-python/tojikit/bots.py: change both together.
import { createHash, randomBytes } from "node:crypto";

export type Options = {
  url: string;
  users: number;
  visits: number;
  concurrency: number;
  think: number;
  seed?: string;
  allowRemote?: boolean;
};

export type Failure = { user: string; step: string; expected: number[]; status: number; message: string };
type Sample = { step: string; ms: number };

const MAX = { users: 500, visits: 20, concurrency: 50, think: 60_000 };
const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The same seed and user number always give the same choices. */
function randomFrom(text: string) {
  let count = 0;
  return () => createHash("sha256").update(`${text}:${count++}`).digest().readUInt32BE() / 2 ** 32;
}

function checked(options: Options) {
  const url = new URL(options.url);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("--url must start with http:// or https://.");
  if (!LOCAL.has(url.hostname) && !options.allowRemote) {
    throw new Error(`${url.hostname} is not this computer. Add --allow-remote only if you may test it.`);
  }
  for (const [name, max] of Object.entries(MAX)) {
    const value = options[name as keyof typeof MAX];
    const min = name === "think" ? 0 : 1;
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(`--${name} must be a whole number from ${min} to ${max}.`);
    }
  }
  return url.origin;
}

export async function runBots(options: Options) {
  const base = checked(options);
  const seed = options.seed ?? randomBytes(8).toString("hex");
  // Part of every email, so one seed gives the same accounts and other seeds do not collide.
  const run = createHash("sha256").update(seed).digest("hex").slice(0, 8);
  const samples: Sample[] = [];
  const failures: Failure[] = [];
  let waits = 0;

  async function send(step: string, method: string, path: string, body?: unknown, cookie?: string) {
    for (let attempt = 0; ; attempt++) {
      const started = performance.now();
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(method === "POST" ? { "x-csrf-protection": "1" } : {}),
          ...(body ? { "content-type": "application/json" } : {}),
          ...(cookie ? { cookie } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      const text = await response.text();
      // The app is protecting itself: wait as long as it asks, then try again.
      if (response.status === 429 && attempt < 3) {
        waits++;
        await sleep(Math.min(Number(response.headers.get("retry-after")) || 1, 60) * 1000);
        continue;
      }
      samples.push({ step, ms: performance.now() - started });
      return { status: response.status, text, headers: response.headers };
    }
  }

  async function journey(number: number): Promise<boolean> {
    const random = randomFrom(`${seed}:${number}`);
    const email = `bot-${run}-${number}@example.test`;
    const password = createHash("sha256").update(`password:${seed}:${number}`).digest("base64url").slice(0, 24);
    const pause = () => sleep(random() * options.think);
    let current = "";

    async function expect(step: string, expected: number[], method: string, path: string, body?: unknown, cookie?: string) {
      current = step;
      await pause();
      const reply = await send(step, method, path, body, cookie);
      if (!expected.includes(reply.status)) {
        failures.push({ user: email, step, expected, status: reply.status, message: reply.text.slice(0, 200) });
        throw new Error("unexpected");
      }
      return reply;
    }

    try {
      // 409 means an earlier run with this seed already made the account.
      await expect("sign up", [201, 409], "POST", "/auth/register", { email, password });
      for (let visit = 0; visit < options.visits; visit++) {
        const login = await expect("log in", [200], "POST", "/auth/login", { email, password });
        const cookie = login.headers.getSetCookie().find((item) => item.startsWith("session="))?.split(";")[0];
        const looks = 1 + Math.floor(random() * 3);
        for (let look = 0; look < looks; look++) {
          const me = await expect("who am I", [200], "GET", "/auth/me", undefined, cookie);
          if (!me.text.includes(email)) {
            failures.push({ user: email, step: "who am I", expected: [200], status: 200, message: "Answered with another account." });
            return false;
          }
        }
        await expect("log out", [204], "POST", "/auth/logout", undefined, cookie);
        // The old session must stop working.
        await expect("after log out", [401], "GET", "/auth/me", undefined, cookie);
      }
      return true;
    } catch (error) {
      if ((error as Error).message !== "unexpected") {
        failures.push({ user: email, step: current, expected: [], status: 0, message: (error as Error).message });
      }
      return false;
    }
  }

  const health = await fetch(`${base}/health`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!health?.ok) throw new Error(`Nothing healthy is answering at ${base}/health. Start the app first.`);

  const started = performance.now();
  let next = 0;
  let passed = 0;
  await Promise.all(
    Array.from({ length: Math.min(options.concurrency, options.users) }, async () => {
      while (next < options.users) if (await journey(++next)) passed++;
    }),
  );
  const seconds = (performance.now() - started) / 1000;
  return { seed, report: summary(base, options, passed, samples, failures, waits, seconds) };
}

function timing(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p: number) => Math.round(sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0);
  const average = Math.round(sorted.reduce((sum, value) => sum + value, 0) / (sorted.length || 1));
  return { average, p50: at(50), p90: at(90), p95: at(95), p99: at(99) };
}

// The seed is left out on purpose: the bots' passwords come from it.
function summary(url: string, options: Options, passed: number, samples: Sample[], failures: Failure[], waits: number, seconds: number) {
  const steps = [...new Set(samples.map((sample) => sample.step))];
  return {
    url,
    users: options.users,
    journeys: { passed, failed: options.users - passed },
    requests: { total: samples.length, failed: failures.length, perSecond: Number((samples.length / seconds).toFixed(1)) },
    latencyMs: timing(samples.map((sample) => sample.ms)),
    steps: Object.fromEntries(
      steps.map((step) => {
        const times = samples.filter((sample) => sample.step === step).map((sample) => sample.ms);
        return [step, { requests: times.length, ...timing(times) }];
      }),
    ),
    rateLimitWaits: waits,
    seconds: Number(seconds.toFixed(1)),
    failures: failures.slice(0, 50),
  };
}

export type Report = Awaited<ReturnType<typeof runBots>>["report"];

export function describe(report: Report, seed: string): string {
  const { journeys, requests, latencyMs: ms } = report;
  return [
    "",
    `Journeys  ${journeys.passed} passed, ${journeys.failed} failed (${report.users} users)`,
    `Requests  ${requests.total} in ${report.seconds}s (${requests.perSecond}/s), ${requests.failed} failed`,
    `Latency   average ${ms.average}ms, p50 ${ms.p50}, p90 ${ms.p90}, p95 ${ms.p95}, p99 ${ms.p99}`,
    ...Object.entries(report.steps).map(([step, item]) => `  ${step.padEnd(14)} ${String(item.requests).padStart(5)} requests, p95 ${item.p95}ms`),
    ...(report.rateLimitWaits ? [`Waited for the rate limit ${report.rateLimitWaits} times.`] : []),
    ...report.failures.slice(0, 5).map((f) => `FAIL ${f.step}: expected ${f.expected.join(" or ") || "a reply"}, got ${f.status} ${f.message}`),
    `Repeat this run with --seed ${seed}. The accounts bot-*@example.test stay in the app's database.`,
  ].join("\n");
}
