import type { Metadata } from "next";
import Code from "../code";
import styles from "../docs.module.css";
import Table from "../table";

export const metadata: Metadata = { title: "Configuration" };

export default function Configuration() {
  return (
    <>
      <h1>Configuration</h1>
      <p className={styles.lead}>
        Settings come from environment variables. Copy <code>.env.example</code> to <code>.env</code> and change what you
        need. Keep <code>.env</code> out of git; the generated <code>.gitignore</code> already lists it.
      </p>

      <h2>Always</h2>
      <Table
        head={["Variable", "Meaning", "If not set"]}
        rows={[
          ["`DATABASE_URL`", "Where the database is", "The app will not start"],
          ["`PORT`", "Port to listen on", "`4000` (Express), `8000` (FastAPI)"],
          ["`HOST`", "Address to listen on", "`127.0.0.1`"],
          ["`APP_URL`", "Your website. Links in emails open it, and Google sign-in returns to it", "`http://localhost:3000`"],
          ["`APP_ENV`", "`production` adds the Secure flag to cookies, which needs HTTPS", "development"],
          ["`TRUST_PROXY`", "Express only. `1` reads the visitor’s address from a load balancer", "off"],
        ]}
      />

      <h2>PostgreSQL</h2>
      <p>The local Docker database in the generated compose file:</p>
      <Code title=".env">{`DATABASE_URL=postgres://tojikit:tojikit@127.0.0.1:5432/app`}</Code>
      <p>
        FastAPI apps use port <code>5433</code>. For Neon or your own server, paste its connection string into{" "}
        <code>DATABASE_URL</code>. Tables are created when the app starts.
      </p>

      <h2>MongoDB</h2>
      <Code title=".env">{`DATABASE_URL=mongodb://tojikit:tojikit@127.0.0.1:27017/app?authSource=admin`}</Code>
      <p>
        FastAPI apps use port <code>27018</code>. For MongoDB Atlas or your own server, change{" "}
        <code>DATABASE_URL</code>.
      </p>
      <p className={styles.note}>The database password in the compose file is for your computer only. Change it anywhere else.</p>

      <h2>Email (SMTP)</h2>
      <p>Needed for email and password, and for magic link.</p>
      <Table
        head={["Variable", "Meaning"]}
        rows={[
          ["`SMTP_URL`", "Your mail server. Required."],
          ["`MAIL_FROM`", "The sender address. Defaults to `no-reply@example.test`."],
        ]}
      />
      <p>
        By default mail goes to a test mailbox (Mailpit) that Docker starts. Read it at{" "}
        <code>http://127.0.0.1:8025</code>. Nothing is really sent.
      </p>
      <Code title=".env, local test mailbox">{`SMTP_URL=smtp://127.0.0.1:1025
MAIL_FROM=no-reply@example.test`}</Code>
      <p>For real email, use your provider’s SMTP address. Characters such as @ in the user name or password must be URL-encoded.</p>
      <Code title=".env, a real provider">{`SMTP_URL=smtps://USER:PASSWORD@smtp.your-provider.com:465
MAIL_FROM=no-reply@your-domain.com`}</Code>

      <h2>Google sign-in</h2>
      <ol>
        <li>
          In the <a href="https://console.cloud.google.com/apis/credentials">Google Cloud console</a>, create an OAuth
          client ID of type “Web application”.
        </li>
        <li>
          Add the redirect URI shown in your <code>.env.example</code>: <code>http://localhost:4000/auth/google/callback</code>{" "}
          for Express, port <code>8000</code> for FastAPI.
        </li>
        <li>Put the two values in .env.</li>
      </ol>
      <Code title=".env">{`GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# Once deployed, the app's own public address:
# PUBLIC_URL=https://api.example.com`}</Code>
      <p>
        With Google chosen, the app will not start until both values are set. The redirect URI is{" "}
        <code>PUBLIC_URL</code> (or <code>http://localhost:PORT</code>) followed by <code>/auth/google/callback</code>,
        and must match the console exactly.
      </p>
    </>
  );
}
