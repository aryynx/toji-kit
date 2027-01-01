import { HttpError } from "./http-error.ts";

// Other websites cannot add a custom header without a CORS preflight, which this API never allows.
export function assertCsrf(method: string, header: string | undefined | null): void {
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && header !== "1") {
    throw new HttpError(403, "Missing the x-csrf-protection header.");
  }
}
