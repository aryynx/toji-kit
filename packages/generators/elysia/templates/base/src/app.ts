import { hostname } from "node:os";
import { node } from "@elysiajs/node";
import { Elysia } from "elysia";
import type { AppOptions } from "./config/env.ts";
import { requireCsrfHeader } from "./middleware/csrf.ts";
import { handleError } from "./middleware/errors.ts";
import { securityHeaders } from "./middleware/headers.ts";
import { jsonBody } from "./middleware/json-body.ts";
import type { Repository } from "./repositories/repository.types.ts";
import { authRoutes } from "./routes/auth.routes.ts";
import type { Mailer } from "./services/mail.service.ts";

export function createApp(repo: Repository, mailer: Mailer, options: AppOptions) {
  return (
    new Elysia({ adapter: node() })
      .onRequest(({ set }) => {
        // For checking a load balancer locally. Leave off in production.
        if (options.exposeInstance) set.headers["x-instance-id"] = hostname();
      })
      .onRequest(securityHeaders)
      .onRequest(requireCsrfHeader)
      .onParse(jsonBody)
      .onError(handleError)
      .get("/health", () => ({ status: "ok" }))
      // Add your own routes here, next to this one.
      .use(authRoutes(repo, mailer, options))
  );
}
