"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import type { Action, Exchange, Target } from "@/lib/backend";
import type { CheckResult, Suite } from "@/lib/checks";
import styles from "./create.module.css";
import Database from "./database";
import Logo from "./logo";

const frameworks = [
  { id: "express", name: "Express", ports: [4000, 4001], start: "npm install && npm start" },
  { id: "fastapi", name: "FastAPI", ports: [8000, 8001], start: "uv sync && uv run python -m app" },
];
// Shown, but not ready to try yet. More frameworks will follow.
const comingSoon = ["Fastify", "Elysia"];
const databases = [
  { id: "postgres", name: "PostgreSQL" },
  { id: "mongodb", name: "MongoDB" },
];
const tabs = ["Account", "Checks", "Database"] as const;
const suites: { id: Suite; name: string }[] = [
  { id: "middleware", name: "Middleware" },
  { id: "sessions", name: "Sessions" },
  { id: "limits", name: "Rate limit" },
  { id: "reset", name: "Password reset" },
  { id: "verification", name: "Email verification" },
  { id: "magic", name: "Magic link" },
  { id: "roles", name: "Admin role" },
  { id: "crm", name: "CRM CRUD" },
];

const headers: HeadersInit = { "content-type": "application/json", "x-tojikit": "1" };

function sentence(action: Action, exchange: Exchange): string {
  const { status, body } = exchange.response;
  if (status === 0) return String(body);
  const data = body as { user?: { email?: string; verified?: boolean; role?: string }; error?: { message?: string } } | null;
  if (action === "verify" && status === 401) return "This browser is not logged in to that account. Log in below, then press Verify my email again.";
  if (data?.error?.message) return data.error.message;
  if (action === "admin" && status < 300) return "You are an admin, so the admin route let you in.";
  if (status >= 400) return `That did not work (status ${status}).`;
  if (action === "graphqlCompanies") {
    const reply = body as { data?: { companies?: { companies?: unknown[] } }; errors?: { message?: string }[] } | null;
    return reply?.errors?.[0]?.message ?? `GraphQL returned ${reply?.data?.companies?.companies?.length ?? 0} of your companies.`;
  }
  if (action === "forgot") return "If that email has an account, a reset link is on its way. Open it from your inbox.";
  if (action === "reset") return "Password changed. Log in with the new one.";
  if (action === "register") return "Account created and you are logged in. We emailed you a link to verify your email.";
  if (action === "sendVerification") return "Verification email sent, unless you are already verified.";
  if (action === "verify") return "Your email is verified.";
  if (action === "magicSend") return "Login link sent. Open it from your inbox within 15 minutes.";
  if (action === "magicLogin") return "You are logged in with the link.";
  if (action === "login") return "You are logged in.";
  if (action === "logout") return "You are logged out.";
  if (!data?.user?.email) return "You are logged in.";
  const state = data.user.verified ? "verified" : "not verified yet";
  return `You are ${data.user.email}, ${state}. Role: ${data.user.role ?? "user"}.`;
}

function Code({ exchange }: { exchange: Exchange }) {
  const { request, response } = exchange;
  const text = (value: unknown) => JSON.stringify(value, null, 2);
  return (
    <pre tabIndex={0} className={styles.code}>
      {`${request.method} ${request.url}\n${text({ headers: request.headers, body: request.body })}\n\n` +
        `Status ${response.status || "none"}\n${text({ headers: response.headers, body: response.body })}`}
    </pre>
  );
}

const googleResults: Record<string, string> = {
  ok: "Signed in with Google. Press Who am I? to see your account.",
  google_failed: "Google sign-in failed. Try again.",
};

// Light unless the person picked dark. Their choice is remembered in this browser.
const themeListeners = new Set<() => void>();
const readTheme = () => (localStorage.getItem("tojikit-theme") === "dark" ? "dark" : "light");
function watchTheme(listener: () => void) {
  themeListeners.add(listener);
  return () => void themeListeners.delete(listener);
}
function saveTheme(theme: string) {
  localStorage.setItem("tojikit-theme", theme);
  themeListeners.forEach((listener) => listener());
}

type Returned = { target?: string; google?: string; page?: string; code?: string };

/** What to show someone who has just opened a link from an email. The link's code stays out of sight. */
const arrivals = {
  "magic-link": { title: "Your login link", hint: "Press the button to finish logging in.", button: "Log in", action: "magicLogin" },
  "verify-email": { title: "Confirm your email", hint: "You need to be logged in to the account you signed up with.", button: "Verify my email", action: "verify" },
  "reset-password": { title: "Choose a new password", hint: "At least 8 characters.", button: "Save new password", action: "reset" },
} as const;

export default function Playground({ returned, showChecks, crmReport }: { returned: Returned; showChecks: boolean; crmReport: ReactNode }) {
  const [startFramework, startDatabase] = returned.target?.split("-") ?? [];
  const [frameworkId, setFramework] = useState(
    frameworks.find((item) => item.id === startFramework)?.id ?? "express",
  );
  const [database, setDatabase] = useState(databases.find((item) => item.id === startDatabase)?.id ?? "postgres");
  const [tab, setTab] = useState<(typeof tabs)[number]>(showChecks ? "Checks" : "Account");
  const [running, setRunning] = useState<Record<string, boolean>>({});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [arrived, setArrived] = useState(() =>
    returned.page && returned.code && Object.hasOwn(arrivals, returned.page)
      ? { ...arrivals[returned.page as keyof typeof arrivals], code: returned.code }
      : undefined,
  );
  const [busy, setBusy] = useState("");
  const theme = useSyncExternalStore(watchTheme, readTheme, () => "light");
  const [answer, setAnswer] = useState<{ ok: boolean; text: string; exchange?: Exchange } | undefined>(() => {
    const text = googleResults[returned.google ?? ""];
    return text ? { ok: returned.google === "ok", text } : undefined;
  });
  const [report, setReport] = useState<CheckResult[]>();
  const [runError, setRunError] = useState("");

  const target = `${frameworkId}-${database}` as Target;
  const index = database === "postgres" ? 0 : 1;
  const framework = frameworks.find((item) => item.id === frameworkId)!;
  const passed = report?.filter((result) => result.status === "passed").length ?? 0;
  const failed = report?.filter((result) => result.status === "failed").length ?? 0;
  const skipped = report?.filter((result) => result.status === "skipped").length ?? 0;

  // Which apps are up, checked again every few seconds.
  useEffect(() => {
    let stopped = false;
    async function check() {
      const found = await Promise.all(
        frameworks.map(async ({ id }) => {
          try {
            const response = await fetch(`/api/try/${id}-${database}/health`, { cache: "no-store" });
            const { exchange } = await response.json();
            return [`${id}-${database}`, exchange.response.status === 200] as const;
          } catch {
            return [`${id}-${database}`, false] as const;
          }
        }),
      );
      if (!stopped) setRunning((before) => ({ ...before, ...Object.fromEntries(found) }));
    }
    void check();
    const timer = setInterval(check, 8000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [database]);

  function choose(set: (id: string) => void, id: string) {
    set(id);
    setAnswer(undefined);
    setReport(undefined);
    setRunError("");
  }

  async function act(action: Action) {
    const token = arrived?.code ?? "";
    setBusy(action);
    const post = action !== "me" && action !== "health" && action !== "admin";
    try {
      const response = await fetch(`/api/try/${target}/${action}`, {
        method: post ? "POST" : "GET",
        headers,
        body: post && action !== "logout" && action !== "graphqlCompanies" ? JSON.stringify({ email, password, token }) : undefined,
      });
      if (!response.ok) throw new Error((await response.json()).message);
      const { exchange } = (await response.json()) as { exchange: Exchange };
      const { status } = exchange.response;
      const gqlErrors = action === "graphqlCompanies" && (exchange.response.body as { errors?: unknown[] } | null)?.errors?.length;
      const ok = status >= 200 && status < 300 && !gqlErrors;
      setAnswer({ ok, text: sentence(action, exchange), exchange });
      if (ok && action === arrived?.action) {
        // Used up: drop it from the page and the address bar.
        setArrived(undefined);
        setPassword("");
        window.history.replaceState(null, "", `/create?target=${target}`);
      }
    } catch (error) {
      setAnswer({ ok: false, text: error instanceof Error ? error.message : "Something failed." });
    } finally {
      setBusy("");
    }
  }

  async function run(suite: Suite) {
    setBusy(`run-${suite}`);
    setReport(undefined);
    setRunError("");
    try {
      const response = await fetch(`/api/run/${target}/${suite}`, { method: "POST", headers });
      if (!response.ok) throw new Error((await response.json()).message);
      setReport(((await response.json()) as { results: CheckResult[] }).results);
    } catch (error) {
      setRunError(error instanceof Error ? error.message : "Something failed.");
    } finally {
      setBusy("");
    }
  }

  function signUp(event: FormEvent) {
    event.preventDefault();
    void act("register");
  }

  const button = (label: string, action: Action) => (
    <button type="button" className={styles.button} disabled={Boolean(busy)} onClick={() => act(action)}>
      {label}
    </button>
  );

  return (
    <main className={styles.page} data-theme={theme}>
      <aside className={styles.rail}>
        <div className={styles.brand}>
          <Logo className={styles.mark} />
          <span>tojikit</span>
        </div>

        <div className={styles.segment} role="group" aria-label="Database">
          {databases.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={database === item.id}
              disabled={Boolean(busy)}
              onClick={() => choose(setDatabase, item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>

        <nav aria-label="Framework" className={styles.list}>
          {frameworks.map((item) => {
            const up = running[`${item.id}-${database}`];
            return (
              <button
                key={item.id}
                type="button"
                aria-current={frameworkId === item.id}
                disabled={Boolean(busy)}
                onClick={() => choose(setFramework, item.id)}
              >
                <i className={up ? styles.up : styles.down} aria-hidden="true" />
                <span>{item.name}</span>
                <small>{up ? `:${item.ports[index]}` : "off"}</small>
              </button>
            );
          })}
          {comingSoon.map((name) => (
            <button key={name} type="button" disabled>
              <i className={styles.down} aria-hidden="true" />
              <span>{name}</span>
              <small>soon</small>
            </button>
          ))}
        </nav>

        <button type="button" className={styles.theme} onClick={() => saveTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </button>
      </aside>

      <div className={styles.main}>
        <div className={styles.tabs} role="tablist">
          {tabs.map((name) => (
            <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)}>
              {name}
            </button>
          ))}
        </div>

        {running[target] === false && (
          <div className={styles.notice} role="status">
            <strong>{framework.name} is not running.</strong> In <code>.generated/{target}</code> run{" "}
            <code>{framework.start}</code>
          </div>
        )}

        {tab === "Account" && (
          <div key="account" className={styles.split}>
            <section className={styles.card}>
              {arrived && (
                <form
                  className={`${styles.form} ${styles.arrived}`}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void act(arrived.action);
                  }}
                >
                  <h2>{arrived.title}</h2>
                  <p>{arrived.hint}</p>
                  {arrived.action === "reset" && (
                    <label>
                      New password
                      <input
                        type="password"
                        autoComplete="new-password"
                        required
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                    </label>
                  )}
                  <button type="submit" className={styles.primary} disabled={Boolean(busy)}>
                    {arrived.button}
                  </button>
                </form>
              )}
              <form onSubmit={signUp} className={styles.form}>
                <label>
                  Email
                  <input
                    type="email"
                    autoComplete="off"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete="off"
                    required
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                <div className={styles.actions}>
                  <button type="submit" className={styles.primary} disabled={Boolean(busy)}>
                    Sign up
                  </button>
                  {button("Log in", "login")}
                  {button("Forgot password", "forgot")}
                </div>
              </form>
              <div className={styles.other}>
                <p>Or without a password</p>
                <button type="button" className={styles.google} disabled={Boolean(busy)} onClick={() => act("magicSend")}>
                  Email me a login link
                </button>
                <a className={styles.google} href={`/google/${target}?start`}>
                  Continue with Google
                </a>
              </div>
              <div className={styles.account}>
                <p>Your account</p>
                <div className={styles.actions}>
                  {button("Who am I?", "me")}
                  {target === "express-postgres" && button("List my companies (GraphQL)", "graphqlCompanies")}
                  {button("Open admin page", "admin")}
                  {button("Resend verification email", "sendVerification")}
                  {button("Log out", "logout")}
                </div>
              </div>
            </section>

            <section className={styles.card} aria-live="polite">
              <h2>Response</h2>
              {answer ? (
                <>
                  <p className={answer.ok ? styles.good : styles.bad}>{answer.text}</p>
                  {answer.exchange && <Code exchange={answer.exchange} />}
                </>
              ) : (
                <p className={styles.muted}>The request and reply appear here.</p>
              )}
            </section>
          </div>
        )}

        {tab === "Checks" && (
          <div className={styles.checks}>
          {crmReport}
          <section key="checks" className={styles.card}>
            <h2>Live checks · {framework.name} / {databases[index].name}</h2>
            <div className={styles.actions}>
              <button type="button" className={styles.primary} disabled={Boolean(busy)} onClick={() => run("all")}>
                {busy.startsWith("run-") ? "Running…" : "Run all checks"}
              </button>
              {suites.map((suite) => (
                <button
                  key={suite.id}
                  type="button"
                  className={styles.button}
                  disabled={Boolean(busy)}
                  onClick={() => run(suite.id)}
                >
                  {suite.name}
                </button>
              ))}
            </div>
            <p className={styles.muted}>Checks create throwaway @example.test accounts in the app&apos;s database. CRM CRUD requires a CRM app and cleans up the records it creates.</p>
            {runError && (
              <p role="alert" className={styles.bad}>
                No complete report was received; execution counts are unknown. {runError}
              </p>
            )}
            {report && (
              <>
                <h2 role="status">
                  {report.length} planned · {passed + failed} executed · {passed} passed · {failed} failed · {skipped} skipped
                </h2>
                <p>{report.reduce((total, result) => total + result.exchanges.length, 0)} backend request attempts, sent sequentially. Mailbox polling is excluded.</p>
                <div className={styles.meter} aria-hidden="true">
                  <span style={{ width: `${(passed / report.length) * 100}%` }} />
                </div>
                <ul className={styles.results}>
                  {report.map((result, position) => (
                    <li key={`${position}-${result.title}`}>
                      <details>
                        <summary>
                          <i className={result.passed ? styles.up : result.status === "skipped" ? styles.down : styles.failed} aria-hidden="true" />
                          <span>{result.title}</span>
                          <small>{result.passed ? "Passed" : result.status === "skipped" ? "Skipped" : "Failed"}</small>
                        </summary>
                        {result.note && <p className={styles.muted}>{result.note}</p>}
                        {result.exchanges.map((exchange, i) => (
                          <Code key={i} exchange={exchange} />
                        ))}
                      </details>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          </div>
        )}

        {tab === "Database" && <Database key={target} target={target} />}
      </div>
    </main>
  );
}
