import type { Metadata } from "next";
import Code from "../code";
import Table from "../table";
import styles from "../docs.module.css";

export const metadata: Metadata = { title: "What you get" };

export default function Project() {
  return (
    <>
      <h1>What you get</h1>
      <p className={styles.lead}>Only the code and packages for the login methods you chose are added.</p>

      <h2>Run it</h2>
      <Code title="Express">{`cd my-app
cp .env.example .env
docker compose up -d db mail
npm install
npm start`}</Code>
      <Code title="FastAPI">{`cd my-app
cp .env.example .env
docker compose up -d db mail
uv sync
uv run python -m app`}</Code>
      <p>
        Leave out <code>mail</code> if Google is your only login method. <code>GET /health</code> answers when the app is
        up. Express listens on port 4000, FastAPI on port 8000.
      </p>

      <h2>Folders</h2>
      <p>
        Express code is in <code>src/</code>, FastAPI code in <code>app/</code>. Both are laid out the same way.
      </p>
      <Code title="my-app">{`src/ or app/
  routes/          which URL calls what
  controllers/     read the request, send the reply
  services/        business logic
  models/          tables or collections
  repositories/    database queries
  validators/      rules for incoming data
  middleware/      login check, rate limit, security headers, errors
  utils/           password hashing, tokens, cookies
tests/
.env.example
Dockerfile
docker-compose.yml
README.md`}</Code>
      <p>
        To add a feature, work down that list and register the new route file in <code>src/app.ts</code> (Express) or{" "}
        <code>app/main.py</code> (FastAPI).
      </p>

      <h2>Tests</h2>
      <Code title="Express">{`npm test
npm run typecheck`}</Code>
      <Code title="FastAPI">{`uv run pytest`}</Code>

      <h2>Built-in protection</h2>
      <Table
        head={["What", "How"]}
        rows={[
          ["Passwords", "Argon2id hashes. 8 to 128 characters."],
          ["Sessions", "A random token in an HttpOnly, SameSite=Lax cookie, valid for 7 days. The database stores only its hash."],
          ["CSRF", "Every request except GET, HEAD and OPTIONS needs the header `x-csrf-protection: 1`."],
          ["Rate limits", "Counted per minute in the database, so they hold across restarts and several copies of the app."],
          ["Request size", "10 KB at most."],
          ["Headers", "No framing, no content sniffing, no referrer, no caching, a strict content security policy."],
        ]}
      />
      <p>
        FastAPI’s interactive docs pages are turned off, because that content security policy would block them.
      </p>
    </>
  );
}
