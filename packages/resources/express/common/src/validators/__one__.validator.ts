import { z } from "zod";
import type { __One__Input, __One__Query } from "../repositories/__one__.types.ts";
import { HttpError } from "../utils/http-error.ts";

// Unknown fields are refused, so a request can never choose the id or the owner.
const schema = z.strictObject({
  @each __field__: __zod__,
});

export function parse__One__(body: unknown): __One__Input {
  const result = schema.safeParse(body);
  if (!result.success) throw new HttpError(400, "Check the fields of the __one__.");
  return result.data;
}

export function parse__One__Changes(body: unknown): Partial<__One__Input> {
  const result = schema.partial().safeParse(body);
  if (!result.success || Object.keys(result.data).length === 0) throw new HttpError(400, "Check the fields of the __one__.");
  return result.data as Partial<__One__Input>;
}

const query = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(100),
  after: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/).optional(),
  @filter __field__: __filter__.optional(),
});

export function parse__One__Query(input: unknown): __One__Query {
  const result = query.safeParse(input);
  if (!result.success) throw new HttpError(400, "Check the search options.");
  const { limit, after, ...filters } = result.data;
  return { limit, after, filters: filters as Record<string, string> };
}
