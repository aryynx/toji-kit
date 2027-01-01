import type { Metadata } from "next";
import Code from "../code";
import styles from "../docs.module.css";
import Table from "../table";

export const metadata: Metadata = { title: "Bot users" };

export default function Bots() {
  return (
    <>
      <h1>Bot users</h1>
      <p className={styles.lead}>Send simulated people through your running app and see what breaks.</p>

      <h2>Run them</h2>
      <p>Start the app, then in another terminal:</p>
      <Code title="npm">{`npx tojikit bots --url http://localhost:4000`}</Code>
      <Code title="uv">{`uvx tojikit bots --url http://localhost:8000`}</Code>
      <p>
        Each user gets its own email, password and session. It signs up, logs in, looks at its account, logs out, checks
        that the old session no longer works, and comes back. The run prints journeys, failures and latency, and saves{" "}
        <code>tojikit-report.json</code>. It exits with code 1 if a journey failed.
      </p>

      <h2>Options</h2>
      <Table
        head={["Option", "Meaning", "Default", "Limit"]}
        rows={[
          ["`--url`", "The running app. Required.", "", ""],
          ["`--users`", "How many users", "10", "500"],
          ["`--visits`", "How often each one comes back", "2", "20"],
          ["`--concurrency`", "How many at once", "5", "50"],
          ["`--think`", "Longest pause before a step, in milliseconds", "0", "60000"],
          ["`--seed`", "Repeat a run", "random", ""],
          ["`--report`", "Where to save the JSON report", "`tojikit-report.json`", ""],
          ["`--allow-remote`", "Test an address that is not this computer", "off", ""],
        ]}
      />

      <h2>Before you run them</h2>
      <ul>
        <li>The app needs email and password login.</li>
        <li>
          The accounts (<code>bot-*@example.test</code>) stay in your database. Do not run this against real data.
        </li>
        <li>
          Signing up sends a verification email to each bot. Keep <code>SMTP_URL</code> pointed at the test mailbox.
        </li>
        <li>When the app’s rate limit answers, the bots wait and try again, so large runs take a while.</li>
        <li>Only use <code>--allow-remote</code> on a server you are allowed to test.</li>
      </ul>
    </>
  );
}
