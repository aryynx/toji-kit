// The two ends of trying Google sign-in from the tester. Open it on localhost, as Google returns there.
import type { NextRequest } from "next/server";
import { isTarget, refusal, targets } from "@/lib/backend";

type Context = { params: Promise<{ target: string }> };

const session = (value: string) => `session=${value}; Path=/; HttpOnly; SameSite=Lax${value ? "" : "; Max-Age=0"}`;

function redirect(location: string, cookies: string[]) {
  const headers = new Headers({ location });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export async function GET(request: NextRequest, { params }: Context) {
  const refused = refusal(request);
  if (refused) return refused;
  const { target } = await params;
  if (!isTarget(target)) return Response.json({ message: "Not found." }, { status: 404 });
  const kept = `tojikit_${target}`;

  // Leaving: hand the app this target's login, so an email account can be linked to Google.
  if (request.nextUrl.searchParams.has("start")) {
    const app = targets[target].replace("127.0.0.1", "localhost");
    return redirect(`${app}/auth/google`, [session(request.cookies.get(kept)?.value ?? "")]);
  }

  // Returning: keep the new session under this target's own name, like every other login.
  const error = request.nextUrl.searchParams.get("error");
  const token = request.cookies.get("session")?.value;
  const back = new URLSearchParams({ target, google: error ?? (token ? "ok" : "google_failed") });
  const cookies = [session("")];
  if (!error && token && /^[A-Za-z0-9_-]{20,100}$/.test(token)) {
    cookies.push(`${kept}=${token}; Path=/api/try; HttpOnly; SameSite=Strict`);
  }
  return redirect(`/create?${back}`, cookies);
}
