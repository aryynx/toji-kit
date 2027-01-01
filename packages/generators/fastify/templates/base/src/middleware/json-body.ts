import type { FastifyInstance } from "fastify";

/** JSON only. An empty body is allowed, and anything else is ignored. */
export function acceptJson(app: FastifyInstance): void {
  const parse = app.getDefaultJsonParser("error", "error");
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("application/json", { parseAs: "string" }, (request, body, done) => {
    if (!body) return done(null, undefined);
    parse(request, body as string, done);
  });
  app.addContentTypeParser("*", { parseAs: "string" }, (_request, _body, done) => done(null, undefined));
}
