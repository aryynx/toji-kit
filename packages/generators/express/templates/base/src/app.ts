import { hostname } from "node:os";
import express from "express";
import type { AppOptions } from "./config/env.ts";
import { requireCsrfHeader } from "./middleware/csrf.ts";
import { handleError, notFound } from "./middleware/errors.ts";
import { securityHeaders } from "./middleware/headers.ts";
import type { Repository } from "./repositories/repository.types.ts";
import { authRoutes } from "./routes/auth.routes.ts";
import type { Mailer } from "./services/mail.service.ts";
import { MAX_BODY_BYTES } from "./utils/security-headers.ts";

export function createApp(repo: Repository, mailer: Mailer, options: AppOptions) {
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
  app.use("/auth", authRoutes(repo, mailer, options));
  app.use(notFound, handleError);
  return app;
}
