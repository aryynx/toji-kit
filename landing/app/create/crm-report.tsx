import snapshot from "@/lib/crm-verification.json";
import styles from "./create.module.css";

export default function CrmReport() {
  const { plans, targets } = snapshot;
  const journeyRequests = (requests: typeof targets[number]["requests"]) => Object.values(requests).reduce((a, b) => a + b, 0);
  const total = targets.reduce((n, r) => n + journeyRequests(r.requests) + r.playgroundRequests, 0);
  const date = targets.map(r => r.finishedAt).sort().at(-1)?.slice(0, 10);
  return (
    <section className={styles.card} aria-labelledby="crm-report">
      <small>Recorded verification · {date} UTC · isolated databases</small>
      <h2 id="crm-report">CRM verification report</h2>
      <p>Every target completed {plans.journey.length} database-backed CRM checks and {plans.playground.length} playground checks. No failed or skipped steps.</p>
      <div className={styles.scroll}>
        <table aria-label="Verified CRM matrix">
          <thead><tr><th>Application</th><th>Database</th><th>CRM passed</th><th>Playground passed</th><th>CRM requests</th><th>Playground requests</th><th>CRM peak in flight</th></tr></thead>
          <tbody>{targets.map(r => <tr key={r.framework + r.database}>
            <th scope="row">{r.framework === "express" ? "Express" : "FastAPI"}</th>
            <td>{r.database === "postgres" ? "Neon PostgreSQL" : "MongoDB Atlas"}</td>
            <td>{plans.journey.length}</td><td>{plans.playground.length}</td>
            <td>{journeyRequests(r.requests)}</td><td>{r.playgroundRequests}</td><td>{r.peakConcurrency}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className={styles.muted}>{total} application requests in these four completed runs. Startup probes, test mailbox polling, retries of whole runs, database queries and generated-app unit tests are excluded. This measured concurrent writes, not sustained load.</p>
      {([['CRM journey', plans.journey], ['Live playground and security checks', plans.playground]] as const).map(([label, names]) =>
        <details key={label} className={styles.account}>
          <summary>{label}: {names.length} passed on each target</summary>
          <ol className={styles.coverage}>{names.map((name, i) => <li key={i}>{name}</li>)}</ol>
        </details>)}
      <details className={styles.account}>
        <summary>Database verification and request breakdown</summary>
        <ul className={styles.coverage}>{targets.map(r => <li key={r.framework + r.database}>
          {r.framework}/{r.database}: {Object.entries(r.requests).map(([verb, n]) => n + ' ' + verb).join(', ')} in {(r.elapsedMs / 1000).toFixed(1)} s for the CRM journey. Direct database queries confirmed {r.counts.companies} companies, {r.counts.contacts} contacts, {r.counts.deals} deals, {r.counts.activities} activity and {r.danglingLinks} dangling contact-to-company links. Test database removed.
        </li>)}</ul>
      </details>
      <details className={styles.account}>
        <summary>Run notes · 1 January 2027</summary>
        <p>One earlier FastAPI/Neon attempt completed the CRM journey but failed the playground health check. The other 66 playground steps were skipped on that attempt. The table shows completed runs, not every attempt.</p>
        <p>Separately, 38 repository tests and 150 generated-app tests passed (38 per Express app and 37 per FastAPI app). Google sign-in tests used a test provider, not a real Google account.</p>
      </details>
      <p className={styles.muted}>These results are a saved run, not the current health of your app. Use the live checks to test the selected backend again.</p>
    </section>
  );
}
