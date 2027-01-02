// Starts the generated apps that have a database: `node scripts/apps.mjs [express fastapi ...]`.
// Reads the database URLs and Google client from .env.local. Without Docker.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const landing = fileURLToPath(new URL("..", import.meta.url));
const secrets = existsSync(`${landing}.env.local`) ? parseEnv(readFileSync(`${landing}.env.local`, "utf8")) : {};
const ports = { express: 4000, fastify: 4100, elysia: 4200, fastapi: 8000 };
const databases = { postgres: secrets.POSTGRES_URL, mongodb: secrets.MONGODB_URL };
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : ["express", "fastapi"];
const appsRoot = resolve(process.env.TOJIKIT_APPS_DIR ?? join(landing, "..", ".generated"));

for (const framework of wanted) {
  for (const [index, [database, url]] of Object.entries(databases).entries()) {
    const name = `${framework}-${database}`;
    const folder = join(appsRoot, name);
    if (!url || !existsSync(folder)) {
      console.log(`${name}: skipped, ${url ? "not generated" : "no database URL in .env.local"}`);
      continue;
    }
    const [command, args] =
      framework === "fastapi" ? ["uv", ["run", "python", "-m", "app"]] : ["node", ["--env-file-if-exists=.env", "src/server.ts"]];
    // Variables set here win over the app's own .env file.
    const app = spawn(command, args, {
      cwd: folder,
      env: {
        ...process.env,
        DATABASE_URL: url,
        PORT: String(ports[framework] + index),
        // Google sign-in returns to the tester, and reset links name it.
        APP_URL: `http://localhost:3001/google/${name}`,
        PUBLIC_URL: `http://localhost:${ports[framework] + index}`,
        GOOGLE_CLIENT_ID: secrets.GOOGLE_CLIENT_ID ?? "",
        GOOGLE_CLIENT_SECRET: secrets.GOOGLE_CLIENT_SECRET ?? "",
        // A real mail server, when set. Otherwise, or with LOCAL_MAIL=1 for running checks, the local test mailbox.
        ...(process.env.LOCAL_MAIL === "1" ? { SMTP_URL: "smtp://127.0.0.1:1025", MAIL_FROM: "no-reply@example.test" }
          : secrets.SMTP_URL ? { SMTP_URL: secrets.SMTP_URL, MAIL_FROM: secrets.MAIL_FROM ?? "" } : {}),
      },
      stdio: "inherit",
    });
    app.on("exit", (code) => console.log(`${name} stopped (${code})`));
  }
}
