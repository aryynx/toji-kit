// Everything under /__many__ needs a logged-in user, who only ever sees their own.
import { Router } from "express";
import { __camel__Controller } from "../controllers/__one__.controller.ts";
import { requireAuth } from "../middleware/auth.ts";
import type { SessionRepository } from "../repositories/repository.types.ts";
import { __camel__Repository } from "../repositories/__one__.repository.ts";
import type { __One__Store } from "../repositories/__one__.types.ts";

export function __camel__Routes(sessions: SessionRepository, store: __One__Store = __camel__Repository()) {
  const router = Router();
  const __camel__ = __camel__Controller(store);
  router.use(requireAuth(sessions));
  router.get("/", __camel__.list);
  router.post("/", __camel__.create);
  router.get("/:id", __camel__.show);
  router.patch("/:id", __camel__.change);
  router.delete("/:id", __camel__.remove);
  return router;
}
