import { z } from "zod";
import { HttpError } from "../utils/http-error.ts";

const email = z
  .string()
  .max(254)
  .regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/)
  .transform((value) => value.toLowerCase());
const password = z.string().min(8).max(128);

function parser<T>(schema: z.ZodType<T>, message: string) {
  return (body: unknown): T => {
    const result = schema.safeParse(body);
    if (!result.success) throw new HttpError(400, message);
    return result.data;
  };
}

export const parseCredentials = parser(
  z.strictObject({ email, password }),
  "Enter a valid email and a password of 8 to 128 characters.",
);
export const parseEmail = parser(z.strictObject({ email }), "Enter a valid email.");
export const parseReset = parser(
  z.strictObject({ token: z.string().min(20).max(100), password }),
  "Enter the reset code and a password of 8 to 128 characters.",
);
