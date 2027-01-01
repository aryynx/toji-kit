import { isTarget, refusal } from "@/lib/backend";
import { readDatabase } from "@/lib/database";

type Context = { params: Promise<{ target: string }> };

export async function GET(request: Request, { params }: Context) {
  const refused = refusal(request);
  if (refused) return refused;

  const { target } = await params;
  if (!isTarget(target)) return Response.json({ message: "Not found." }, { status: 404 });
  try {
    return Response.json({ tables: await readDatabase(target) });
  } catch {
    return Response.json({ message: "The database is not reachable. Is Docker running?" }, { status: 502 });
  }
}
