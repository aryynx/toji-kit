import type { NextRequest } from "next/server";
import { actions, call, isAction, isTarget, refusal, targets } from "@/lib/backend";

type Context = { params: Promise<{ target: string; action: string }> };

async function handle(request: NextRequest, { params }: Context) {
  const refused = refusal(request);
  if (refused) return refused;

  const { target, action } = await params;
  if (!isTarget(target) || !isAction(action) || actions[action].method !== request.method) {
    return Response.json({ message: "Not found." }, { status: 404 });
  }

  let body: unknown;
  if (action === "graphqlCompanies") {
    if (target !== "express-postgres") return Response.json({ message: "GraphQL is available on Express/PostgreSQL CRM." }, { status: 404 });
    body = { query: "{ companies(limit: 5) { companies { id name } next } }" };
  }
  if (["register", "login", "forgot", "reset", "verify", "magicSend", "magicLogin"].includes(action)) {
    const input = await request.json().catch(() => null);
    const pick = (name: string) => String(input?.[name] ?? "");
    body =
      action === "verify" || action === "magicLogin"
        ? { token: pick("token") }
        : action === "forgot" || action === "magicSend"
        ? { email: pick("email") }
        : action === "reset"
          ? { token: pick("token"), password: pick("password") }
          : { email: pick("email"), password: pick("password") };
  }

  // Each app gets its own cookie: both apps call theirs "session".
  const cookieName = `tojikit_${target}`;
  const reply = await call(target, action, {
    body,
    token: request.cookies.get(cookieName)?.value,
  });

  const response = Response.json({
    exchange: reply.exchange,
    address: targets[target],
  });
  if (reply.token !== undefined) {
    const life = reply.token ? "" : "; Max-Age=0";
    response.headers.append(
      "set-cookie",
      `${cookieName}=${reply.token}; Path=/api/try; HttpOnly; SameSite=Strict${life}`,
    );
  }
  return response;
}

export const GET = handle;
export const POST = handle;
