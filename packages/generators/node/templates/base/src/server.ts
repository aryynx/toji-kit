import { createApp } from "./app.ts";
import { loadEnv } from "./config/env.ts";
import { listen } from "./listen.ts";
import { createRepository } from "./repositories/repository.ts";
import { createMailer } from "./services/mail.service.ts";

const env = loadEnv();
const repo = createRepository(env.databaseUrl);
await repo.init();
const app = createApp(repo, createMailer(env.smtpUrl, env.mailFrom), env);
const server = await listen(app, env.port, env.host);
console.log(`API on http://${env.host}:${server.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await server.close();
    await repo.close();
  });
}
