export type Env = {
  databaseUrl: string;
  smtpUrl: string;
  mailFrom: string;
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
    smtpUrl: required("SMTP_URL"),
    mailFrom: source.MAIL_FROM ?? "no-reply@example.test",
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
export type AppOptions = Pick<Env, "production" | "appUrl"> & Partial<Pick<Env, "trustProxy" | "exposeInstance">>;
