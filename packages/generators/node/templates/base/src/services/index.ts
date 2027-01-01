// The outside services the app talks to, built once at start.
import type { Env } from "../config/env.ts";
import { createMailer, type Mailer } from "./mail.service.ts"; // #email-password

export type Services = {
  mailer: Mailer; // #email-password
};

export function createServices(env: Env): Services {
  return {
    mailer: createMailer(env.smtpUrl, env.mailFrom), // #email-password
  };
}
