import { HttpError } from "../utils/http-error.ts";
import { MAX_BODY_BYTES } from "../utils/security-headers.ts";

/** JSON only, read no further than the size limit. */
export async function jsonBody({ request, contentType }: { request: Request; contentType: string }) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "Invalid request.");
    chunks.push(chunk);
  }
  // null, not undefined: undefined would make Elysia try to read the body again.
  if (!size || !contentType.startsWith("application/json")) return null;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid request.");
  }
}
