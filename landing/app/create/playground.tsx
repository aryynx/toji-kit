"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import type { Action, Exchange, Target } from "@/lib/backend";
import type { CheckResult, Suite } from "@/lib/checks";
import styles from "./create.module.css";
import Database from "./database";
import Logo from "./logo";
import Scene from "./scene";

const frameworks = [
  { id: "express", name: "Express", start: "npm install\nnpm start" },
  { id: "fastify", name: "Fastify", start: "npm install\nnpm start" },
  { id: "elysia", name: "Elysia", start: "npm install\nnpm start" },
  { id: "fastapi", name: "FastAPI", start: "uv sync\nuv run python -m app" },
];
const databases = [
  { id: "postgres", name: "PostgreSQL" },
  { id: "mongodb", name: "MongoDB" },
];

const suites: { id: Suite; name: string }[] = [
  { id: "middleware", name: "Middleware" },
  { id: "sessions", name: "Sessions and Who am I" },
  { id: "limits", name: "Rate limit" },
  { id: "reset", name: "Password reset" },
];

const button = "";
const primary = styles.primary;
const input = "";

function headers(): HeadersInit {
  return { "content-type": "application/json", "x-tojikit": "1" };
}

function sentence(action: Action, exchange: Exchange): string {
  const { status, body } = exchange.response;
  if (status === 0) return String(body);
  const data = body as { user?: { email?: string }; error?: { message?: string } } | null;
  if (data?.error?.message) return data.error.message;
  if (status >= 400) return `That did not work (status ${status}).`;
  if (action === "forgot") return "Check the test mailbox at http://127.0.0.1:8025 for the reset link.";
  if (action === "reset") return "Your password was changed. Log in with the new one.";
  if (action === "register") return "Your account was created. You can log in now.";
  if (action === "login") return "You are logged in.";
  if (action === "logout") return "You are logged out.";
  return `You are ${data?.user?.email ?? "logged in"}.`;
}

function Details({ exchange }: { exchange: Exchange }) {
  const { request, response } = exchange;
  return (
    <pre
      tabIndex={0}
      className="mt-3 overflow-x-auto rounded-lg bg-neutral-100 p-4 text-sm leading-6 dark:bg-neutral-900"
    >
      {`${request.method} ${request.url}\n${JSON.stringify(
        { headers: request.headers, body: request.body },
        null,
        2,
      )}\n\nStatus ${response.status || "none"}\n${JSON.stringify(
        { headers: response.headers, body: response.body },
        null,
        2,
      )}`}
    </pre>
  );
}

function Section({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <section className="mt-16">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-neutral-600 dark:text-neutral-400">{intro}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function Playground() {
  const [frameworkId, setFramework] = useState("express");
  const [database, setDatabase] = useState("postgres");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState("");
  const [answer, setAnswer] = useState<{ ok: boolean; text: string; exchange?: Exchange }>();
  const [report, setReport] = useState<{ title: string; results: CheckResult[] }>();
  const [runError, setRunError] = useState("");

  const target = `${frameworkId}-${database}` as Target;
  const framework = frameworks.find((item) => item.id === frameworkId)!;
  const databaseName = databases.find((item) => item.id === database)!.name;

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
        headers: headers(),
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
      const response = await fetch(`/api/run/${target}/${suite}`, {
        method: "POST",
        headers: headers(),
      });
      if (!response.ok) throw new Error((await response.json()).message);
      const { results } = (await response.json()) as { results: CheckResult[] };
      const passed = results.filter((result) => result.passed).length;
      setReport({ title: `${passed} of ${results.length} checks passed (${framework.name}, ${databaseName})`, results });
    } catch (error) {
      setRunError(error instanceof Error ? error.message : "Something failed.");
    } finally {
      setBusy("");
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void act("register");
  }

  return (
    <main className={styles.page}>
      <Scene />
      <header className={styles.hero}>
        <Logo className={styles.mark} />
        <h1>tojikit</h1>
        <p className={styles.muted}>Sign up, log in and test your backend on your own computer.</p>
        <div className={styles.score} aria-hidden="true">
          {report?.results.map((result) => (
            <span key={result.title} className={result.passed ? undefined : styles.failed} />
          ))}
        </div>
      </header>
      <div className={styles.body}>

      <fieldset className="space-y-2" disabled={Boolean(busy)}>
        <legend className="sr-only">Which app to talk to</legend>
        {[
          { label: "Framework", items: frameworks, value: frameworkId, set: setFramework },
          { label: "Database", items: databases, value: database, set: setDatabase },
        ].map((group) => (
          <div key={group.label} className="flex flex-wrap gap-6">
            <span className="w-24 text-neutral-600 dark:text-neutral-400">{group.label}</span>
            {group.items.map((item) => (
              <label key={item.id} className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name={group.label}
                  checked={group.value === item.id}
                  onChange={() => choose(group.set, item.id)}
                />
                {item.name}
              </label>
            ))}
          </div>
        ))}
      </fieldset>
      <details className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
        <summary className="cursor-pointer">How do I start this app?</summary>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-neutral-100 p-4 dark:bg-neutral-900">
          {`pnpm generate --framework ${frameworkId} --database ${database}\ncd .generated/${target}\ncp .env.example .env\ndocker compose up -d db mail\n${framework.start}`}
        </pre>
      </details>

      <div className={styles.columns}>
      <Section title="Try it" intro="Use any made-up email. Passwords need at least 8 characters.">
        <form onSubmit={submit} className="space-y-5">
          <label className="block">
            Email
            <input
              className={input}
              type="email"
              autoComplete="off"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="block">
            Password
            <input
              className={input}
              type="password"
              autoComplete="off"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-3 pt-2">
            <button type="submit" className={primary} disabled={Boolean(busy)}>
              Sign up
            </button>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => act("login")}>
              Log in
            </button>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => act("me")}>
              Who am I?
            </button>
            <button type="button" className={button} disabled={Boolean(busy)} onClick={() => act("logout")}>
              Log out
            </button>
          </div>
        </form>
        <details className="mt-6">
          <summary className="cursor-pointer">Forgot your password?</summary>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            Send the link, open <a className="underline" href="http://127.0.0.1:8025" target="_blank" rel="noreferrer">the test mailbox</a>,
            copy the code after token=, type a new password above, then reset.
          </p>
          <button type="button" className={`${button} mt-3`} disabled={Boolean(busy)} onClick={() => act("forgot")}>
            Send reset link
          </button>
          <label className="mt-4 block">
            Reset code
            <input className={input} value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" />
          </label>
          <button type="button" className={`${button} mt-3`} disabled={Boolean(busy)} onClick={() => act("reset")}>
            Reset password
          </button>
        </details>
        <div aria-live="polite" className="mt-6">
          {answer && (
            <>
              <p className={answer.ok ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}>
                {answer.text}
              </p>
              {answer.exchange && (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-neutral-600 dark:text-neutral-400">
                    Technical details
                  </summary>
                  <Details exchange={answer.exchange} />
                </details>
              )}
            </>
          )}
        </div>
      </Section>

      <Section
        title="Check it"
        intro="These create throwaway accounts ending in @example.test in the app's database."
      >
        <div className="flex flex-wrap gap-3">
          <button type="button" className={primary} disabled={Boolean(busy)} onClick={() => run("all")}>
            Run all tests
          </button>
          {suites.map((suite) => (
            <button key={suite.id} type="button" disabled={Boolean(busy)} onClick={() => run(suite.id)}>
              {suite.name}
            </button>
          ))}
        </div>
        <p role="status" className="mt-6">
          {busy.startsWith("run-") ? "Running…" : (report?.title ?? "")}
        </p>
        {runError && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {runError}
          </p>
        )}
        {report && (
          <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-800">
            {report.results.map((result) => (
              <li key={result.title}>
                <details className="py-3">
                  <summary className="cursor-pointer">
                    <span
                      className={`mr-3 inline-block w-14 text-sm font-semibold ${
                        result.passed
                          ? "text-green-700 dark:text-green-400"
                          : "text-red-700 dark:text-red-400"
                      }`}
                    >
                      {result.passed ? "Passed" : "Failed"}
                    </span>
                    {result.title}
                  </summary>
                  {result.note && <p className="mt-2 text-sm">{result.note}</p>}
                  {result.exchanges.map((exchange, index) => (
                    <Details key={index} exchange={exchange} />
                  ))}
                </details>
              </li>
            ))}
          </ul>
        )}
      </Section>
      </div>

      <Database key={target} target={target} />
      </div>
    </main>
  );
}
