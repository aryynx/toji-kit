import type { Metadata } from "next";
import Code from "../code";
import styles from "../docs.module.css";

export const metadata: Metadata = { title: "Admin role" };

export default function Admin() {
  return (
    <>
      <h1>Admin role</h1>
      <p className={styles.note}>
        Not in the published release (0.3.0) yet. Apps created with it have no admin role. It is coming in the next
        release.
      </p>
      <p className={styles.lead}>
        Everyone signs up as a user. Only a command run on the server makes an admin; no web route can grant the role.
      </p>

      <h2>Make an admin</h2>
      <p>The account must exist and its email must be verified.</p>
      <Code title="Express">{`npm run make-admin -- you@example.com`}</Code>
      <Code title="FastAPI">{`uv run python -m app.make_admin you@example.com`}</Code>
      <p>
        The command reads <code>DATABASE_URL</code> and the other settings from <code>.env</code>. Becoming an admin ends
        the account’s existing logins, so log in again.
      </p>

      <h2>Remove an admin</h2>
      <Code title="Express">{`npm run make-admin -- you@example.com --remove`}</Code>
      <Code title="FastAPI">{`uv run python -m app.make_admin you@example.com --remove`}</Code>
      <p>It takes effect on the next request, because the database is checked every time.</p>

      <h2>Admin routes</h2>
      <p>
        Routes under <code>/admin</code> need a logged-in, verified admin: <code>401</code> when not logged in,{" "}
        <code>403</code> for anyone else. <code>GET /admin/check</code> answers <code>{`{"admin": true}`}</code>, and{" "}
        <code>GET /auth/me</code> also returns <code>role</code>.
      </p>
      <p>
        Add your own routes in <code>src/routes/admin.routes.ts</code> (Express) or <code>app/routes/admin_routes.py</code>{" "}
        (FastAPI). The check already covers everything in that file.
      </p>
      <p>
        Admins are kept in their own table, <code>admins</code>, not in a field on the user, so nothing a user sends can
        set the role.
      </p>
    </>
  );
}
