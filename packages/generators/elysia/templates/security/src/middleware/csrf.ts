import { assertCsrf } from "../utils/csrf.ts";

export function requireCsrfHeader({ request }: { request: Request }): void {
  assertCsrf(request.method, request.headers.get("x-csrf-protection"));
}
