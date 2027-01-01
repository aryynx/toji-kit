// The links in the emails open here (APP_URL is this folder), so send the code on to the tester.
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { isTarget } from "@/lib/backend";

type Context = { params: Promise<{ target: string; page: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const { target, page } = await params;
  const code = request.nextUrl.searchParams.get("token") ?? "";
  const known = isTarget(target) && ["verify-email", "reset-password", "magic-link"].includes(page);
  if (!known || !/^[A-Za-z0-9_-]{20,100}$/.test(code)) redirect("/create");
  redirect(`/create?${new URLSearchParams({ target, page, code })}`);
}
