import { SECURITY_HEADERS } from "../utils/security-headers.ts";

export function securityHeaders({ set }: { set: { headers: object } }): void {
  Object.assign(set.headers, SECURITY_HEADERS);
}
