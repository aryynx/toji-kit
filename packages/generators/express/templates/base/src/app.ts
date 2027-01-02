import { hostname } from "node:os";
import express from "express";
import type { AppOptions } from "./config/env.ts";
import { requireCsrfHeader } from "./middleware/csrf.ts";
import { handleError, notFound } from "./middleware/errors.ts";
import { securityHeaders } from "./middleware/headers.ts";
import type { Repository } from "./repositories/repository.types.ts";
import { authRoutes } from "./routes/auth.routes.ts"; // #email-password
import { verificationRoutes } from "./routes/verification.routes.ts"; // #email-password
import { googleRoutes } from "./routes/google.routes.ts"; // #google
import { magicLinkRoutes } from "./routes/magic-link.routes.ts"; // #magic-link
import { adminRoutes } from "./routes/admin.routes.ts";
import { graphqlRoutes } from "./routes/graphql.routes.ts"; // #crm-graphql
import { sessionRoutes } from "./routes/session.routes.ts";
import type { Services } from "./services/index.ts";
import { MAX_BODY_BYTES } from "./utils/security-headers.ts";

export function createApp(repo: Repository, services: Services, options: AppOptions) {
  const app = express();
  app.disable("x-powered-by");
  // Behind a load balancer the real client address is in X-Forwarded-For.
  if (options.trustProxy) app.set("trust proxy", 1);
  if (options.exposeInstance) {
    // For checking a load balancer locally. Leave off in production.
    app.use((_req, res, next) => {
      res.set("X-Instance-Id", hostname());
      next();
    });
  }
  app.use(securityHeaders, requireCsrfHeader, express.json({ limit: MAX_BODY_BYTES }));
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  // Add your own routes here, next to this one.
  app.use("/auth", sessionRoutes(repo, options));
  app.use("/auth", authRoutes(repo, services.mailer, options)); // #email-password
  app.use("/auth", verificationRoutes(repo, services.mailer, options)); // #email-password
  app.use("/auth", googleRoutes(repo, options)); // #google
  app.use("/auth", magicLinkRoutes(repo, services.mailer, options)); // #magic-link
  app.use("/admin", adminRoutes(repo));
  app.use("/graphql", graphqlRoutes(repo)); // #crm-graphql
  app.use(notFound, handleError);
  return app;
}
