import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";

export async function listen(app: FastifyInstance, port: number, host: string) {
  await app.listen({ port, host });
  return { port: (app.server.address() as AddressInfo).port, close: () => app.close() };
}
