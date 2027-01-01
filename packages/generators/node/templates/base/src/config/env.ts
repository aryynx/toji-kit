import type { GoogleConfig } from "../services/google.provider.ts"; // #google

export type Env = {
  databaseUrl: string;
  smtpUrl: string; // #email-password|magic-link
  mailFrom: string; // #email-password|magic-link
  google: GoogleConfig; // #google
  appUrl: string;
  host: string;
  port: number;
  production: boolean;
  trustProxy: boolean;
  exposeInstance: boolean;
};

export function loadEnv(source = process.env): Env {
  const required = (name: string) => {
    const value = source[name];
    if (!value) throw new Error(`Missing environment variable ${name}. Copy .env.example to .env and set it.`);
    return value;
  };
  const port = Number(source.PORT ?? __PORT__);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a number from 1 to 65535.");
  }
  return {
    databaseUrl: required("DATABASE_URL"),
    smtpUrl: required("SMTP_URL"), // #email-password|magic-link
    mailFrom: source.MAIL_FROM ?? "no-reply@example.test", // #email-password|magic-link
    // #if google
    google: {
      clientId: required("GOOGLE_CLIENT_ID"),
      clientSecret: required("GOOGLE_CLIENT_SECRET"),
      // Must match an "Authorized redirect URI" in the Google Cloud console, character for character.
      redirectUri: `${source.PUBLIC_URL ?? `http://localhost:${port}`}/auth/google/callback`,
    },
    // #endif
    // Reset links point here. It is never taken from the request, which an attacker controls.
    appUrl: source.APP_URL ?? "http://localhost:3000",
    port,
    host: source.HOST ?? "127.0.0.1",
    production: source.APP_ENV === "production",
    trustProxy: source.TRUST_PROXY === "1",
    exposeInstance: source.EXPOSE_INSTANCE === "1",
  };
}

/** The settings createApp needs. */
export type AppOptions = Pick<Env, "production" | "appUrl"> &
  Pick<Env, "google"> & // #google
  Partial<Pick<Env, "trustProxy" | "exposeInstance">>;
