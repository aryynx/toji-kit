"use client";

import { useEffect, useState, type FormEvent } from "react";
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
];

const headers: HeadersInit = { "content-type": "application/json", "x-tojikit": "1" };

function sentence(action: Action, exchange: Exchange): string {
  const { status, body } = exchange.response;
  if (status === 0) return String(body);
  const data = body as { user?: { email?: string }; error?: { message?: string } } | null;
  if (data?.error?.message) return data.error.message;
  if (status >= 400) return `That did not work (status ${status}).`;
  if (action === "forgot") return "Reset email sent. Open the test mailbox to get the code.";
  if (action === "reset") return "Password changed. Log in with the new one.";
  if (action === "register") return "Account created. You can log in now.";
  if (action === "login") return "You are logged in.";
  if (action === "logout") return "You are logged out.";
  return `You are ${data?.user?.email ?? "logged in"}.`;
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
  login_to_link: "This email already has an account. Log in with its password, then continue with Google to link them.",
  google_failed: "Google sign-in failed. Try again.",
};

type Returned = { target?: string; google?: string };

export default function Playground({ returned }: { returned: Returned }) {
  const [startFramework, startDatabase] = returned.target?.split("-") ?? [];
  const [frameworkId, setFramework] = useState(
    frameworks.find((item) => item.id === startFramework)?.id ?? "express",
  );
  const [database, setDatabase] = useState(databases.find((item) => item.id === startDatabase)?.id ?? "postgres");
  const [tab, setTab] = useState<(typeof tabs)[number]>("Account");
  const [running, setRunning] = useState<Record<string, boolean>>({});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState("");
  const [answer, setAnswer] = useState<{ ok: boolean; text: string; exchange?: Exchange } | undefined>(() => {
    const text = googleResults[returned.google ?? ""];
    return text ? { ok: returned.google === "ok", text } : undefined;
  });
  const [report, setReport] = useState<CheckResult[]>();
  const [runError, setRunError] = useState("");

  const target = `${frameworkId}-${database}` as Target;
  const index = database === "postgres" ? 0 : 1;
  const framework = frameworks.find((item) => item.id === frameworkId)!;
  const passed = report?.filter((result) => result.passed).length ?? 0;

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
    setBusy(action);
    const post = action !== "me" && action !== "health";
    try {
      const response = await fetch(`/api/try/${target}/${action}`, {
        method: post ? "POST" : "GET",
        headers,
        body: post && action !== "logout" ? JSON.stringify({ email, password, token: code.trim() }) : undefined,
      });
      if (!response.ok) throw new Error((await response.json()).message);
      const { exchange } = (await response.json()) as { exchange: Exchange };
      const { status } = exchange.response;
      setAnswer({ ok: status >= 200 && status < 300, text: sentence(action, exchange), exchange });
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
    <main className={styles.page}>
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
                  {button("Who am I?", "me")}
                  {button("Log out", "logout")}
                </div>
              </form>
              <a className={styles.google} href={`/google/${target}?start`}>
                Continue with Google
              </a>
              <details className={styles.more}>
                <summary>Forgot password</summary>
                <div className={styles.form}>
                  <p>
                    Send the email, open the{" "}
                    <a href="http://127.0.0.1:8025" target="_blank" rel="noreferrer">
                      test mailbox
                    </a>
                    , and copy the code after <code>token=</code>.
                  </p>
                  <div className={styles.actions}>{button("Send reset email", "forgot")}</div>
                  <label>
                    Reset code
                    <input autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} />
                  </label>
                  <div className={styles.actions}>{button("Set new password", "reset")}</div>
                </div>
              </details>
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
          <section key="checks" className={styles.card}>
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
            <p className={styles.muted}>Checks create throwaway @example.test accounts in the app&apos;s database.</p>
            {runError && (
              <p role="alert" className={styles.bad}>
                {runError}
              </p>
            )}
            {report && (
              <>
                <h2 role="status">
                  {passed} of {report.length} passed
                </h2>
                <div className={styles.meter} aria-hidden="true">
                  <span style={{ width: `${(passed / report.length) * 100}%` }} />
                </div>
                <ul className={styles.results}>
                  {report.map((result, position) => (
                    <li key={`${position}-${result.title}`}>
                      <details>
                        <summary>
                          <i className={result.passed ? styles.up : styles.failed} aria-hidden="true" />
                          <span>{result.title}</span>
                          <small>{result.passed ? "Passed" : "Failed"}</small>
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
        )}

        {tab === "Database" && <Database key={target} target={target} />}
      </div>
    </main>
  );
}
