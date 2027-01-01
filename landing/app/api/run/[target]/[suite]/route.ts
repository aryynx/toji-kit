import { isTarget, refusal } from "@/lib/backend";
import { isSuite, runSuite } from "@/lib/checks";

type Context = { params: Promise<{ target: string; suite: string }> };

export async function POST(request: Request, { params }: Context) {
  const refused = refusal(request);
  if (refused) return refused;

  const { target, suite } = await params;
  if (!isTarget(target) || !isSuite(suite)) {
    return Response.json({ message: "Not found." }, { status: 404 });
  }
  return Response.json({ results: await runSuite(target, suite) });
}
