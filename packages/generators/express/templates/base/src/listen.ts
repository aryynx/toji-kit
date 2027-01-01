import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Express } from "express";

export async function listen(app: Express, port: number, host: string) {
  const server = app.listen(port, host);
  await once(server, "listening");
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
