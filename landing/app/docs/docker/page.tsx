import type { Metadata } from "next";
import Code from "../code";
import styles from "../docs.module.css";
import Table from "../table";

export const metadata: Metadata = { title: "Docker" };

export default function Docker() {
  return (
    <>
      <h1>Docker</h1>
      <p className={styles.lead}>Every app comes with a Dockerfile and a docker-compose.yml for development.</p>

      <h2>Only the database and mailbox</h2>
      <p>Run your code on your computer and the services in Docker.</p>
      <Code>{`docker compose up -d db mail`}</Code>

      <h2>Everything in Docker</h2>
      <Code>{`cp .env.example .env
docker compose up --build`}</Code>
      <Table
        head={["Service", "What", "On your computer"]}
        rows={[
          ["`db`", "PostgreSQL or MongoDB, with a health check and a volume that keeps the data", "Express: 5432 or 27017. FastAPI: 5433 or 27018."],
          ["`mail`", "Mailpit test mailbox, when the app sends email", "SMTP 1025, web 8025"],
          ["`app`", "Your app, started once the database is healthy", "Express: 4000. FastAPI: 8000."],
        ]}
      />
      <p>All ports are bound to 127.0.0.1, and services restart unless you stop them.</p>
      <p className={styles.note}>
        The app container gets <code>APP_URL</code>, <code>MAIL_FROM</code> and the Google settings from your{" "}
        <code>.env</code>. It uses the test mailbox, because <code>SMTP_URL</code> there points at your computer. For real
        email in Docker, set <code>DOCKER_SMTP_URL</code>. Apps made with 0.3.0 need these lines added by hand to the{" "}
        <code>app</code> service.
      </p>

      <h2>Stop</h2>
      <Code>{`docker compose down        # keeps the data
docker compose down -v     # deletes the data`}</Code>

      <h2>Production</h2>
      <p>
        The Dockerfile builds a production image: it runs as a non-root user with <code>APP_ENV=production</code> and has
        a health check. Give it a real <code>DATABASE_URL</code>, <code>APP_URL</code> and <code>SMTP_URL</code>, and put
        it behind HTTPS. The compose file is for development, so change the database password before using it elsewhere.
      </p>
    </>
  );
}
