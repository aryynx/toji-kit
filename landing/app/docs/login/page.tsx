import type { Metadata } from "next";
import Code from "../code";
import styles from "../docs.module.css";
import Table from "../table";

export const metadata: Metadata = { title: "Login and routes" };

const HEAD = ["Route", "Send", "What happens"];

export default function Login() {
  return (
    <>
      <h1>Login and routes</h1>
      <p className={styles.lead}>
        All methods share one user table and one session cookie, so a mix of them needs nothing connected by hand.
      </p>

      <h2>Calling the API</h2>
      <p>
        Send JSON, and add <code>x-csrf-protection: 1</code> to every POST. Errors look like{" "}
        <code>{`{"error": {"message": "..."}}`}</code>.
      </p>
      <Code>{`curl -i http://localhost:4000/auth/register \\
  -H "content-type: application/json" \\
  -H "x-csrf-protection: 1" \\
  -d '{"email":"you@example.com","password":"a-long-password"}'`}</Code>
      <p className={styles.note}>
        The API allows no cross-origin calls. Have your website reach it on its own address, for example through a proxy
        or rewrite.
      </p>

      <h2>Every app</h2>
      <Table
        head={HEAD}
        rows={[
          ["`GET /health`", "", "`{\"status\":\"ok\"}`"],
          ["`GET /auth/me`", "Session cookie", "The user: `id`, `email`, `verified`. `401` if not logged in."],
          ["`POST /auth/logout`", "Session cookie", "Ends the session. `204`."],
        ]}
      />

      <h2>Email and password</h2>
      <Table
        head={HEAD}
        rows={[
          ["`POST /auth/register`", "`email`, `password`", "Creates the account, logs in and emails a verification link. `201`, or `409` if taken."],
          ["`POST /auth/login`", "`email`, `password`", "Starts a session. `401` if wrong."],
          ["`POST /auth/send-verification`", "Session cookie", "Sends a new verification link. `204`."],
          ["`POST /auth/verify-email`", "Session cookie, `token`", "Marks the email verified. `204`."],
          ["`POST /auth/forgot-password`", "`email`", "Emails a reset link if the account exists. The reply is the same either way."],
          ["`POST /auth/reset-password`", "`token`, `password`", "Sets the password, verifies the email and logs out every session. `204`."],
        ]}
      />

      <h2>Google</h2>
      <Table
        head={HEAD}
        rows={[
          ["`GET /auth/google`", "Send the browser here", "Redirects to Google."],
          ["`GET /auth/google/callback`", "Called by Google", "Sets the session cookie and returns to `APP_URL`. On failure, to `APP_URL?error=google_failed`."],
        ]}
      />
      <p>
        Google has checked the email, so signing in opens the account that has it. If that account was never verified,
        its password and logins are removed first, because someone else may have made it.
      </p>

      <h2>Magic link</h2>
      <Table
        head={HEAD}
        rows={[
          ["`POST /auth/magic-link`", "`email`", "Emails a login link."],
          ["`POST /auth/magic-link/verify`", "`token`", "Logs in, creating the account if there was none."],
        ]}
      />
      <p>
        The link works once, for 15 minutes. It is confirmed with a POST on purpose: mail scanners open links and would
        use the token up. As with Google, an account that was never verified loses its password and logins.
      </p>

      <h2>Pages your website needs</h2>
      <p>
        Emails link to your website, not to the API. Each page reads <code>token</code> from the address and sends it to
        the API.
      </p>
      <Table
        head={["Link in the email", "Sends the token to", "Valid for"]}
        rows={[
          ["`APP_URL/verify-email?token=...`", "`POST /auth/verify-email`, while logged in to that account", "24 hours"],
          ["`APP_URL/reset-password?token=...`", "`POST /auth/reset-password`", "30 minutes"],
          ["`APP_URL/magic-link?token=...`", "`POST /auth/magic-link/verify`", "15 minutes"],
        ]}
      />

      <h2>Protecting your own routes</h2>
      <p>
        People can log in before verifying their email. Use <code>requireVerified</code> to close a route to them.
      </p>
      <Code title="Express">{`import { requireAuth, requireVerified } from "../middleware/auth.ts";

router.get("/orders", requireAuth(repo), requireVerified, (req, res) => {
  res.json({ user: res.locals.user });
});`}</Code>
      <Code title="FastAPI">{`from fastapi import Depends
from app.middleware.auth import require_auth, require_verified

@router.get("/orders")
def orders(user=Depends(require_verified(require_auth(repo)))):
    return {"email": user.email}`}</Code>

      <h2>Rate limits</h2>
      <p>
        Attempts per minute. Over the limit, the reply is <code>429</code> with <code>Retry-After</code>.
      </p>
      <Table
        head={["Route", "Per address", "Per address and email"]}
        rows={[
          ["register", "30", ""],
          ["login", "60", "5"],
          ["forgot-password", "30", "3"],
          ["reset-password", "30", ""],
          ["send-verification", "3", ""],
          ["verify-email", "30", ""],
          ["google/callback", "30", ""],
          ["magic-link", "30", "3"],
          ["magic-link/verify", "30", ""],
        ]}
      />
    </>
  );
}
