import type { AddressInfo } from "node:net";
import type { AnyElysia } from "elysia";

// The Node adapter keeps the real server under "raw", which Elysia's types do not describe.
type NodeServer = {
  raw: { ready(): Promise<unknown>; close(force: boolean): Promise<void>; node: { server: { address(): unknown } } };
};

export async function listen(app: AnyElysia, port: number, host: string) {
  const { raw } = await new Promise<NodeServer>((done) => {
    app.listen({ port, hostname: host }, (server) => done(server as unknown as NodeServer));
  });
  await raw.ready();
  return { port: (raw.node.server.address() as AddressInfo).port, close: () => raw.close(true) };
}
