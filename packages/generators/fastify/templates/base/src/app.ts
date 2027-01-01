import { hostname } from "node:os";
import fastify from "fastify";
import type { AppOptions } from "./config/env.ts";
import { requireCsrfHeader } from "./middleware/csrf.ts";
import { handleError, notFound } from "./middleware/errors.ts";
import { securityHeaders } from "./middleware/headers.ts";
import { acceptJson } from "./middleware/json-body.ts";
import type { Repository } from "./repositories/repository.types.ts";
import { authRoutes } from "./routes/auth.routes.ts";
import type { Mailer } from "./services/mail.service.ts";
import { MAX_BODY_BYTES } from "./utils/security-headers.ts";

export function createApp(repo: Repository, mailer: Mailer, options: AppOptions) {
  const app = fastify({
    bodyLimit: MAX_BODY_BYTES,
    // Behind a load balancer the real client address is in X-Forwarded-For.
    // Trust one proxy in front of the app, and no more.
    trustProxy: options.trustProxy ? (_address: string, hop: number) => hop < 1 : false,
    forceCloseConnections: true,
  });
  acceptJson(app);
  app.addHook("onRequest", securityHeaders);
  app.addHook("onRequest", requireCsrfHeader);
  if (options.exposeInstance) {
    // For checking a load balancer locally. Leave off in production.
    app.addHook("onRequest", async (_request, reply) => void reply.header("x-instance-id", hostname()));
  }
  app.setErrorHandler(handleError);
  app.setNotFoundHandler(notFound);
  app.get("/health", async () => ({ status: "ok" }));
  // Add your own routes here, next to this one.
  app.register(authRoutes(repo, mailer, options), { prefix: "/auth" });
  return app;
}
