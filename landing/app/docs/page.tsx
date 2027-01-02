import Link from "next/link";
import styles from "./docs.module.css";
import Table from "./table";

export default function Introduction() {
  return (
    <>
      <h1>A backend you own</h1>
      <p className={styles.lead}>
        tojikit is an open-source command line tool that writes a working backend with login and a database. The result is
        ordinary Express or FastAPI code, with no tojikit package or runtime inside it.
      </p>
      <p>
        Create an app, run it, change anything. Delete tojikit afterwards and your app still runs. To create your first
        one, go to <Link href="/docs/install">Install and options</Link>.
      </p>
      <p className={styles.note}>
        These pages describe the current source checkout. Published packages may differ.
      </p>

      <h2>What works</h2>
      <Table
        head={["", ""]}
        rows={[
          ["Frameworks", "Express (TypeScript, on Node.js) and FastAPI (Python)"],
          ["Databases", "PostgreSQL and MongoDB"],
          ["App types", "Authentication only, or a CRM with companies, contacts, deals and activities"],
          ["Login", "Email and password, Google, magic link, or any mix of them"],
          ["Security", "Argon2id password hashes, HttpOnly cookie sessions, CSRF header, rate limits, security headers, request size limit"],
          ["Included", "Tests, Dockerfile, Docker Compose with a database, `.env.example`, and a test mailbox when the app sends email"],
          ["Testing", "Bot users that sign up, log in and come back"],
        ]}
      />

      <h2>Not ready yet</h2>
      <Table
        head={["Planned", "Where it stands"]}
        rows={[
          ["Fastify and Elysia", "Coming soon. The command line refuses them for now."],
          ["Dashboard and e-commerce apps", "Not available yet."],
          ["Load, stress and security testing tools", "Not built. Bot users are the only testing tool so far."],
        ]}
      />
    </>
  );
}
