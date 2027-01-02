// Server only: talks to the local apps. The target list is fixed on purpose.
export const targets = {
  "express-postgres": "http://127.0.0.1:4000",
  "express-mongodb": "http://127.0.0.1:4001",
  "fastapi-postgres": "http://127.0.0.1:8000",
  "fastapi-mongodb": "http://127.0.0.1:8001",
  "fastify-postgres": "http://127.0.0.1:4100",
  "fastify-mongodb": "http://127.0.0.1:4101",
  "elysia-postgres": "http://127.0.0.1:4200",
  "elysia-mongodb": "http://127.0.0.1:4201",
} as const;

export type Target = keyof typeof targets;

export const actions = {
  health: { method: "GET", path: "/health" },
  register: { method: "POST", path: "/auth/register" },
  login: { method: "POST", path: "/auth/login" },
  forgot: { method: "POST", path: "/auth/forgot-password" },
  reset: { method: "POST", path: "/auth/reset-password" },
  logout: { method: "POST", path: "/auth/logout" },
  me: { method: "GET", path: "/auth/me" },
  admin: { method: "GET", path: "/admin/check" },
  graphqlCompanies: { method: "POST", path: "/graphql" },
  sendVerification: { method: "POST", path: "/auth/send-verification" },
  verify: { method: "POST", path: "/auth/verify-email" },
  magicSend: { method: "POST", path: "/auth/magic-link" },
  magicLogin: { method: "POST", path: "/auth/magic-link/verify" },
} as const;

export type Action = keyof typeof actions;

export interface Exchange {
  request: { method: string; url: string; headers: Record<string, string>; body?: unknown };
  /** status 0 means the app did not answer. */
  response: { status: number; headers: Record<string, string>; body: unknown };
}

export interface Reply {
  status: number;
  exchange: Exchange;
  headers: Headers;
  /** The new session token, or "" when the app cleared it. Never send this to the browser. */
  token?: string;
}

const allowedHosts = new Set(["localhost:3001", "127.0.0.1:3001", "[::1]:3001"]);

const shownHeaders = ["content-type", "set-cookie", "retry-after", "content-security-policy"];

export function isTarget(value: string): value is Target {
  return Object.hasOwn(targets, value);
}

export function isAction(value: string): value is Action {
  return Object.hasOwn(actions, value);
}

/**
 * Only this page, opened on this computer, may use the proxy. The Host check stops DNS
 * rebinding; the custom header and Origin check stop other websites posting to it.
 */
export function refusal(request: Request): Response | null {
  const host = request.headers.get("host") ?? "";
  if (!allowedHosts.has(host)) return Response.json({ message: "Unknown host." }, { status: 421 });
  if (request.method === "GET") return null;
  const origin = request.headers.get("origin");
  if (request.headers.get("x-tojikit") !== "1" || (origin && origin !== `http://${host}`)) {
    return Response.json({ message: "Request refused." }, { status: 403 });
  }
  return null;
}

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      /password|token|secret|cookie/i.test(key) ? "(hidden)" : redact(item),
    ]),
  );
}

export async function call(
  target: Target,
  action: Action,
  options: RequestOptions = {},
): Promise<Reply> {
  const { method, path } = actions[action];
  return request(target, method, path, options);
}

interface RequestOptions { body?: unknown; token?: string; csrf?: boolean }

export const crmCollections = {
  company: "companies", contact: "contacts", deal: "deals", activity: "activities",
} as const;
export type Resource = keyof typeof crmCollections;
export const isRecordId = (id: unknown): id is string =>
  typeof id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);

// Only the server-side suite calls these routes; the interactive proxy stays allowlisted.
export function crmCall(
  target: Target, resource: Resource, method: "POST" | "GET" | "PATCH" | "DELETE",
  options: RequestOptions & { token: string }, id?: string,
): Promise<Reply> {
  if (!options.token || (id !== undefined && !isRecordId(id)) ||
      ((method === "PATCH" || method === "DELETE") && !id)) throw new Error("Missing session or invalid record ID.");
  return request(target, method, `/${crmCollections[resource]}${id ? `/${id}` : ""}`, options);
}

async function request(target: Target, method: string, path: string, options: RequestOptions): Promise<Reply> {
  const url = targets[target] + path;

  const headers: Record<string, string> = {};
  if (method !== "GET" && options.csrf !== false) headers["x-csrf-protection"] = "1";
  if (options.body !== undefined) headers["content-type"] = "application/json";
  if (options.token) headers.cookie = `session=${options.token}`;

  const request: Exchange["request"] = {
    method,
    url,
    headers: { ...headers, ...(options.token ? { cookie: "session=(hidden)" } : {}) },
    body: redact(options.body),
  };

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const text = (await response.text()).slice(0, 4000);
    let body: unknown = text || null;
    try {
      body = redact(JSON.parse(text));
    } catch {
      // Not JSON: keep the text.
    }

    const shown: Record<string, string> = {};
    for (const name of shownHeaders) {
      const value = response.headers.get(name);
      if (value) shown[name] = value.replace(/session=[^;,]*/g, "session=(hidden)");
    }

    const cookie = response.headers.getSetCookie().find((item) => item.startsWith("session="));
    const value = cookie?.slice("session=".length).split(";")[0];
    const token = value === undefined ? undefined : /^[A-Za-z0-9_-]{20,100}$/.test(value) ? value : "";

    return {
      status: response.status,
      exchange: { request, response: { status: response.status, headers: shown, body } },
      headers: response.headers,
      token,
    };
  } catch {
    const message = `Nothing is answering at ${targets[target]}. Start the ${target} app first.`;
    return {
      status: 0,
      exchange: { request, response: { status: 0, headers: {}, body: message } },
      headers: new Headers(),
    };
  }
}
