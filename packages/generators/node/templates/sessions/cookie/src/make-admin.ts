// npm run make-admin -- you@example.com            gives the admin role
// npm run make-admin -- you@example.com --remove   takes it away
import { loadEnv } from "./config/env.ts";
import { createRepository } from "./repositories/repository.ts";
import { makeAdmin, removeAdmin } from "./services/admin.service.ts";

const [email, flag] = process.argv.slice(2);
if (!email || (flag && flag !== "--remove")) {
  console.error("Use: npm run make-admin -- <email> [--remove]");
  process.exit(1);
}

const repo = createRepository(loadEnv().databaseUrl);
await repo.init();
try {
  await (flag ? removeAdmin : makeAdmin)(repo, email);
  console.log(flag ? `${email} is no longer an admin.` : `${email} is now an admin. They need to log in again.`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await repo.close();
}
